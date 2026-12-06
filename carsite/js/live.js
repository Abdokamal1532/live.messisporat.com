// عرض البث المباشر فقط عند فتح رابط /watch/<token> أو ?watch=<token>
const LIVE = {
    base: "https://live.messisporat.com",
    every: 30000
};

let curStreamUrl = "";
let liveCheckTimer = null;
let liveCountdownTimer = null;

function getWatchToken() {
    const m = window.location.pathname.match(/^\/watch\/([A-Za-z0-9_-]+)/);
    if (m && m[1]) return m[1];
    return new URLSearchParams(window.location.search).get("watch") || "";
}

function withAutoplay(rawUrl) {
    try {
        const u = new URL(rawUrl, window.location.origin);
        if (!u.searchParams.has("autoplay")) u.searchParams.set("autoplay", "1");
        if (!u.searchParams.has("playsinline")) u.searchParams.set("playsinline", "1");
        return u.toString();
    } catch (e) {
        return rawUrl + (rawUrl.includes("?") ? "&" : "?") + "autoplay=1&playsinline=1";
    }
}

function toggleLiveFullscreen() {
    const wrap = document.getElementById("liveFrameWrap");
    if (!wrap) return;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else {
        if (wrap.requestFullscreen) wrap.requestFullscreen();
        else if (wrap.webkitRequestFullscreen) wrap.webkitRequestFullscreen();
    }
}

function startLiveCountdown(expiresAt) {
    if (liveCountdownTimer) clearInterval(liveCountdownTimer);
    const timerEl = document.getElementById("liveCountdown");
    const box = document.getElementById("live");
    if (!timerEl || !expiresAt) return;

    const pad = (n) => String(n).padStart(2, "0");
    function tick() {
        const diff = expiresAt - Math.floor(Date.now() / 1000);
        if (diff <= 0) {
            clearInterval(liveCountdownTimer);
            if (box) {
                box.innerHTML = `<div class="live-ended">انتهى البث المباشر</div>`;
                box.classList.add("on");
            }
            return;
        }
        const h = Math.floor(diff / 3600);
        const m = Math.floor((diff % 3600) / 60);
        const s = diff % 60;
        timerEl.textContent = `${pad(h)}:${pad(m)}:${pad(s)}`;
    }
    tick();
    liveCountdownTimer = setInterval(tick, 1000);
}

async function checkLive() {
    const box = document.getElementById("live");
    if (!box) return;

    const token = getWatchToken();
    if (!token) {
        curStreamUrl = "";
        box.innerHTML = "";
        box.classList.remove("on");
        return;
    }

    try {
        const apiBase = window.location.origin.includes("messisporat.com") ? window.location.origin : LIVE.base;
        const res = await fetch(`${apiBase}/api/live/watch/${encodeURIComponent(token)}`, { cache: "no-store" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const d = await res.json();

        if (d.active && typeof d.stream_url === "string" && d.stream_url.trim() !== "") {
            if (curStreamUrl !== d.stream_url) {
                curStreamUrl = d.stream_url;
                const title = d.match_title || "البث المباشر";
                const renderPlayer = () => {
                    box.innerHTML = `
                        <div class="live-head">
                            <div class="live-head-title">
                                <span class="live-dot"></span>
                                <h2 class="sec" style="margin:0;border:0;padding:0">${title}</h2>
                            </div>
                            <div class="live-head-actions">
                                <span class="live-countdown" id="liveCountdown">--:--:--</span>
                                <button type="button" class="live-fs-btn" onclick="toggleLiveFullscreen()" title="تكبير الشاشة">⛶ تكبير الشاشة</button>
                            </div>
                        </div>
                    <div class="live-frame-wrap" id="liveFrameWrap">
                        <iframe src="${encodeURI(withAutoplay(d.stream_url))}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" referrerpolicy="no-referrer-when-downgrade" allowfullscreen title="${title}"></iframe>
                    </div>`;
                    box.classList.add("on");
                    startLiveCountdown(Number(d.expires_at || 0));
                };

                renderPlayer();
            } else {
                box.classList.add("on");
                startLiveCountdown(Number(d.expires_at || 0));
            }
            return;
        }
    } catch (e) {
        // تجاهل أخطاء الشبكة المؤقتة
    }

    curStreamUrl = "";
    if (liveCountdownTimer) clearInterval(liveCountdownTimer);
    box.innerHTML = `<div class="live-ended">انتهى البث المباشر أو غير متاح حالياً</div>`;
    box.classList.add("on");
}

function initLive() {
    if (!getWatchToken()) return;
    checkLive();
    if (!liveCheckTimer) {
        liveCheckTimer = setInterval(checkLive, LIVE.every);
    }
}
