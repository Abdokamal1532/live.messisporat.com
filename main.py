import json
import os
import secrets
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
DATA_FILE = BASE_DIR / "data" / "streams.json"
TEMPLATES = Jinja2Templates(directory=str(BASE_DIR / "templates"))

# Load .env file if present
_env_file = BASE_DIR / ".env"
if _env_file.is_file():
    for _line in _env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
        _line = _line.strip()
        if not _line or _line.startswith("#") or "=" not in _line:
            continue
        _k, _v = _line.split("=", 1)
        os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))

LIVE_API_SECRET = os.getenv("LIVE_API_SECRET", "change-me-in-production")
LIVE_BASE_URL = os.getenv("LIVE_BASE_URL", "http://127.0.0.1:8055").rstrip("/")
MESSISPORAT_API_URL = os.getenv("MESSISPORAT_API_URL", "https://messisporat.com/match/live-streams-feed.php").strip()
LAST_FETCH_ERROR: Optional[str] = None
DEBUG = os.getenv("DEBUG", "0") == "1"
# دومينات موقعك المسموح لها تسأل عن البث (مفصولة بفاصلة). مثال: https://mysite.com,https://www.mysite.com
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
_CACHE: Dict[str, Any] = {"t": 0.0, "d": None}

app = FastAPI(title="MessiSporat Live Stream Service")
app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["GET"], allow_headers=["*"])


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
    # كاش 5 ثواني عشان الموقع بيسأل كل شوية ومنضغطش على الفيد
    if _CACHE["d"] is not None and time.time() - _CACHE["t"] < 5:
        return _CACHE["d"]
    data = _load_streams_raw()
    _CACHE["t"], _CACHE["d"] = time.time(), data
    return data


def _load_streams_raw() -> Dict[str, Any]:
    global LAST_FETCH_ERROR
    LAST_FETCH_ERROR = None
    if MESSISPORAT_API_URL:
        try:
            req = urllib.request.Request(
                MESSISPORAT_API_URL,
                headers={"X-Live-Api-Key": LIVE_API_SECRET, "User-Agent": "Mozilla/5.0"},
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                if isinstance(data, dict):
                    return data
                LAST_FETCH_ERROR = "Invalid JSON structure from feed"
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="ignore")[:300]
            LAST_FETCH_ERROR = f"HTTP {exc.code}: {body}"
        except Exception as exc:
            LAST_FETCH_ERROR = f"{type(exc).__name__}: {exc}"

    if not DATA_FILE.exists():
        return {}
    try:
        content = DATA_FILE.read_text(encoding="utf-8")
        data = json.loads(content)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def save_streams(data: Dict[str, Any]) -> None:
    _CACHE["t"] = 0.0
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


@app.get("/api/live/current")
def current_live(response: Response) -> Dict[str, Any]:
    """الموقع بيسأل هنا. لو فيه بث شغال دلوقتي يرجع لينك الصفحة فقط، وإلا active=False."""
    response.headers["Cache-Control"] = "no-store"
    now_ts = int(time.time())
    live = [
        s for s in load_streams().values()
        if isinstance(s, dict) and s.get("token") and s.get("stream_url") and is_stream_active(s, now_ts)
    ]
    if not live:
        return {"ok": True, "active": False}
    s = min(live, key=lambda x: int(x.get("expires_at", 0)))
    return {"ok": True, "active": True, "watch_url": f"{LIVE_BASE_URL}/watch/{s['token']}", "expires_at": int(s["expires_at"])}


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


@app.get("/api/live/watch/{token}")
def watch_token_status(token: str, response: Response) -> Dict[str, Any]:
    """يرجع بيانات البث الخاص بـ token معين فقط لو شغال حالياً."""
    response.headers["Cache-Control"] = "no-store"
    streams = load_streams()
    matched = None
    for s in streams.values():
        if isinstance(s, dict) and s.get("token") == token:
            matched = s
            break
    now_ts = int(time.time())
    if not matched or not matched.get("stream_url") or not is_stream_active(matched, now_ts):
        return {"ok": True, "active": False}
    return {
        "ok": True,
        "active": True,
        "match_title": matched.get("match_title", "البث المباشر"),
        "stream_url": matched.get("stream_url", ""),
        "expires_at": int(matched.get("expires_at", 0)),
    }


@app.get("/watch/{token}", response_class=HTMLResponse)
def watch_stream(request: Request, token: str):
    carsite_index = BASE_DIR / "carsite" / "index.html"
    if carsite_index.is_file():
        return HTMLResponse(content=carsite_index.read_text(encoding="utf-8"))

    streams = load_streams()
    matched = None
    for s in streams.values():
        if s.get("token") == token:
            matched = s
            break

    now_ts = int(time.time())
    active = is_stream_active(matched, now_ts) if matched else False
    return TEMPLATES.TemplateResponse(
        request=request,
        name="watch.html",
        context={
            "active": active,
            "stream": matched or {},
            "expires_at": int(matched.get("expires_at", 0)) if matched else 0,
            "debug_error": LAST_FETCH_ERROR if DEBUG else None,
        },
    )


@app.get("/ads.txt", response_class=PlainTextResponse)
def ads_txt() -> PlainTextResponse:
    ads_file = BASE_DIR / "ads.txt"
    if not ads_file.is_file():
        raise HTTPException(status_code=404, detail="ads.txt not found")
    return PlainTextResponse(
        content=ads_file.read_text(encoding="utf-8"),
        media_type="text/plain; charset=utf-8",
    )


CARSITE_DIR = BASE_DIR / "carsite"
if CARSITE_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(CARSITE_DIR), html=True), name="carsite")
