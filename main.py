import json
import os
import secrets
import tempfile
import time
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
DATA_FILE = BASE_DIR / "data" / "streams.json"
TEMPLATES = Jinja2Templates(directory=str(BASE_DIR / "templates"))

LIVE_API_SECRET = os.getenv("LIVE_API_SECRET", "change-me-in-production")
LIVE_BASE_URL = os.getenv("LIVE_BASE_URL", "http://127.0.0.1:8055").rstrip("/")

app = FastAPI(title="MessiSporat Live Stream Service")


class StreamCreatePayload(BaseModel):
    match_id: str
    match_title: str = ""
    stream_url: Optional[str] = ""
    starts_at: int
    expires_at: int
    is_enabled: bool = True


class StreamStopPayload(BaseModel):
    match_id: str


def verify_api_key(x_live_api_key: Optional[str]) -> None:
    if not x_live_api_key or not secrets.compare_digest(x_live_api_key, LIVE_API_SECRET):
        raise HTTPException(status_code=401, detail="Unauthorized")


def load_streams() -> Dict[str, Any]:
    if not DATA_FILE.exists():
        return {}
    try:
        content = DATA_FILE.read_text(encoding="utf-8")
        data = json.loads(content)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def save_streams(data: Dict[str, Any]) -> None:
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(dir=str(DATA_FILE.parent), prefix="streams_", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        os.replace(tmp_path, DATA_FILE)
    except Exception:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        raise


def is_stream_active(stream: Dict[str, Any], now: Optional[int] = None) -> bool:
    if not stream or not stream.get("is_enabled"):
        return False
    now_ts = now if now is not None else int(time.time())
    starts_at = int(stream.get("starts_at", 0))
    expires_at = int(stream.get("expires_at", 0))
    return starts_at <= now_ts < expires_at


@app.get("/health")
def health() -> Dict[str, Any]:
    return {"ok": True, "status": "healthy", "time": int(time.time())}


@app.post("/api/streams/create")
def create_stream(
    payload: StreamCreatePayload,
    x_live_api_key: Optional[str] = Header(default=None, alias="X-Live-Api-Key"),
) -> Dict[str, Any]:
    verify_api_key(x_live_api_key)
    match_id = payload.match_id.strip()
    if not match_id.isdigit():
        raise HTTPException(status_code=400, detail="Invalid match_id")

    streams = load_streams()
    existing = streams.get(match_id, {})
    token = existing.get("token") or secrets.token_urlsafe(16)
    watch_url = f"{LIVE_BASE_URL}/watch/{token}"
    now_ts = int(time.time())

    record = {
        "match_id": match_id,
        "match_title": payload.match_title.strip(),
        "token": token,
        "watch_url": watch_url,
        "stream_url": (payload.stream_url or "").strip(),
        "starts_at": int(payload.starts_at),
        "expires_at": int(payload.expires_at),
        "is_enabled": bool(payload.is_enabled),
        "updated_at": now_ts,
    }
    streams[match_id] = record
    save_streams(streams)

    return {"ok": True, "data": record, "active": is_stream_active(record, now_ts)}


@app.post("/api/streams/stop")
def stop_stream(
    payload: StreamStopPayload,
    x_live_api_key: Optional[str] = Header(default=None, alias="X-Live-Api-Key"),
) -> Dict[str, Any]:
    verify_api_key(x_live_api_key)
    match_id = payload.match_id.strip()
    streams = load_streams()
    if match_id not in streams:
        raise HTTPException(status_code=404, detail="Stream not found")

    now_ts = int(time.time())
    streams[match_id]["is_enabled"] = False
    streams[match_id]["expires_at"] = min(int(streams[match_id].get("expires_at", now_ts)), now_ts)
    streams[match_id]["updated_at"] = now_ts
    save_streams(streams)

    return {"ok": True, "data": streams[match_id], "active": False}


@app.get("/api/streams/status/{match_id}")
def stream_status(match_id: str) -> Dict[str, Any]:
    streams = load_streams()
    stream = streams.get(match_id)
    if not stream:
        return {"ok": True, "active": False, "data": None}
    return {"ok": True, "active": is_stream_active(stream), "data": stream}


@app.get("/watch/{token}", response_class=HTMLResponse)
def watch_stream(request: Request, token: str):
    streams = load_streams()
    matched = None
    for s in streams.values():
        if s.get("token") == token:
            matched = s
            break

    now_ts = int(time.time())
    active = is_stream_active(matched, now_ts) if matched else False
    return TEMPLATES.TemplateResponse(
        "watch.html",
        {
            "request": request,
            "active": active,
            "stream": matched or {},
            "expires_at": int(matched.get("expires_at", 0)) if matched else 0,
        },
    )
