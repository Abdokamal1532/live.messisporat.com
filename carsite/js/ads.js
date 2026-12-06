// إعدادات Google Ad Manager (AdX) الاحترافية — وحدات متنوعة بدون تكرار + Rewarded Ad رسمي
const NET = "/23212078890/";

const UNIT_POOLS = {
    top:    [NET + "live_top_banner"],
    infeed: [NET + "M1", NET + "m2"],
    side:   [NET + "s-1", NET + "s-2", NET + "s-3"],
    bottom: [NET + "M1", NET + "m2", NET + "m3", NET + "s-1", NET + "s-2", NET + "s-3"],
    anchor: [NET + "live_top_banner"]
};

const UNIT_SIZES = {
    top:    [[970, 90], [728, 90], [320, 100], [320, 50]],
    infeed: [[728, 90], [336, 280], [300, 250], [320, 100]],
    side:   [[160, 600], [120, 600], [300, 250]],
    bottom: [[336, 280], [300, 250], [320, 100]],
    anchor: [[728, 90], [320, 50]]
};

let adsInitialized = false;
let rewardedTriggered = false;

window.googletag = window.googletag || { cmd: [] };
(function () {
    if (document.querySelector('script[src*="securepubads.g.doubleclick.net/tag/js/gpt.js"]')) return;
    const s = document.createElement("script");
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
    document.head.appendChild(s);
})();

function initAds() {
    if (adsInitialized) return;
    const els = [...document.querySelectorAll(".ad[data-pos]")];
    if (!els.length) return;
    adsInitialized = true;

    googletag.cmd.push(function () {
        const pubads = googletag.pubads();

        const mapTop = googletag.sizeMapping()
            .addSize([1024, 0], [[970, 90], [728, 90]])
            .addSize([768, 0], [[728, 90]])
            .addSize([0, 0], [[320, 100], [320, 50]])
            .build();

        const mapInfeed = googletag.sizeMapping()
            .addSize([900, 0], [[728, 90], [336, 280], [300, 250]])
            .addSize([0, 0], [[336, 280], [300, 250], [320, 100]])
            .build();

        const mapSide = googletag.sizeMapping()
            .addSize([1280, 0], [[160, 600], [120, 600]])
            .addSize([0, 0], [])
            .build();

        const mapBottom = googletag.sizeMapping()
            .addSize([768, 0], [[336, 280], [300, 250]])
            .addSize([0, 0], [[300, 250], [320, 100]])
            .build();

        const mapAnchor = googletag.sizeMapping()
            .addSize([768, 0], [[728, 90]])
            .addSize([0, 0], [[320, 50]])
            .build();

        const mappings = { top: mapTop, infeed: mapInfeed, side: mapSide, bottom: mapBottom, anchor: mapAnchor };
        const poolCounters = { top: 0, infeed: 0, side: 0, bottom: 0, anchor: 0 };

        pubads.addEventListener("slotRenderEnded", function (event) {
            const slotEl = document.getElementById(event.slot.getSlotElementId());
            if (!slotEl) return;
            const box = slotEl.closest(".ad-box, .ad-anchor");

            if (event.isEmpty) {
                slotEl.style.display = "none";
                if (box) {
                    box.style.display = "none";
                    if (box.classList.contains("ad-anchor")) {
                        document.body.style.paddingBottom = "12px";
                    }
                }
            } else {
                slotEl.style.display = "flex";
                slotEl.style.height = "auto";
                if (box) {
                    box.style.display = box.classList.contains("ad-anchor") ? "flex" : "block";
                    box.style.height = "auto";
                    if (box.classList.contains("ad-anchor")) {
                        document.body.style.paddingBottom = "76px";
                    }
                }
            }
        });

        els.forEach((el, i) => {
            const pos = el.dataset.pos || "bottom";
            const pool = UNIT_POOLS[pos] || UNIT_POOLS.bottom;
            const idx = poolCounters[pos] || 0;
            poolCounters[pos] = idx + 1;
            const unitPath = pool[idx % pool.length];
            const sizes = UNIT_SIZES[pos] || UNIT_SIZES.bottom;

            el.id = "div-gpt-ad-" + i;
            const slot = googletag.defineSlot(unitPath, sizes, el.id);
            if (slot) {
                if (mappings[pos]) slot.defineSizeMapping(mappings[pos]);
                slot.setTargeting("pos", pos);
                slot.addService(pubads);
            }
        });

        pubads.enableLazyLoad({
            fetchMarginPercent: 200,
            renderMarginPercent: 100,
            mobileScaling: 2.0
        });
        pubads.collapseEmptyDivs(true);
        pubads.enableSingleRequest();
        googletag.enableServices();

        els.forEach(el => googletag.display(el.id));
    });
}

// إعلان بمكافأة الرسمي من Google Ad Manager (/23212078890/GAd_Reward) قبل عرض البث
function triggerRewardedAd(onComplete) {
    if (rewardedTriggered) {
        onComplete();
        return;
    }
    rewardedTriggered = true;

    let finished = false;
    const finish = () => {
        if (finished) return;
        finished = true;
        onComplete();
    };

    const fallbackTimer = setTimeout(finish, 4500);

    googletag.cmd.push(function () {
        try {
            const rewardedSlot = googletag.defineOutOfPageSlot(
                NET + "GAd_Reward",
                googletag.enums.OutOfPageFormat.REWARDED
            );
            if (!rewardedSlot) {
                clearTimeout(fallbackTimer);
                finish();
                return;
            }

            const pubads = googletag.pubads();
            rewardedSlot.addService(pubads);

            pubads.addEventListener("rewardedSlotReady", function (event) {
                clearTimeout(fallbackTimer);
                try {
                    event.makeRewardedVisible();
                } catch (e) {
                    finish();
                }
            });

            pubads.addEventListener("rewardedSlotClosed", function () {
                clearTimeout(fallbackTimer);
                googletag.destroySlots([rewardedSlot]);
                finish();
            });

            pubads.addEventListener("rewardedSlotGranted", function () {
                clearTimeout(fallbackTimer);
                finish();
            });

            pubads.addEventListener("slotRenderEnded", function (event) {
                if (event.slot === rewardedSlot && event.isEmpty) {
                    clearTimeout(fallbackTimer);
                    googletag.destroySlots([rewardedSlot]);
                    finish();
                }
            });

            googletag.enableServices();
            googletag.display(rewardedSlot);
        } catch (e) {
            clearTimeout(fallbackTimer);
            finish();
        }
    });
}
