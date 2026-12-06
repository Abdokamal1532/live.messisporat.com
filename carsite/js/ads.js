// إعدادات Google Ad Manager (AdX) الاحترافية: /23212078890/live_top_banner
const NET = "/23212078890/";
const AD_UNIT = NET + "live_top_banner";

const UNITS = {
    top:    { path: AD_UNIT, sizes: [[970, 90], [728, 90], [320, 100], [320, 50]] },
    infeed: { path: AD_UNIT, sizes: [[728, 90], [336, 280], [300, 250], [320, 100]] },
    side:   { path: AD_UNIT, sizes: [[160, 600], [120, 600]] },
    bottom: { path: AD_UNIT, sizes: [[336, 280], [300, 250], [320, 100]] },
    anchor: { path: AD_UNIT, sizes: [[728, 90], [320, 50]] }
};

let adsInitialized = false;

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
            const u = UNITS[pos] || UNITS.bottom;
            el.id = "div-gpt-ad-" + i;
            const slot = googletag.defineSlot(u.path, u.sizes, el.id);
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
