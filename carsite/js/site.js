const SITE = { name: "سيارات", phone: "0100 000 0000", mail: "info@messisporat.com" };
const ad = (p) => `<div class="ad-box ad-${p}"><span class="ad-lbl">إعلان</span><div class="ad" data-pos="${p}"></div></div>`;

function head() {
    return `<header class="top"><div class="wrap"><a class="logo" href="index.html">${SITE.name}<b>.</b></a><nav><a href="index.html">الرئيسية</a><a href="cars.html">السيارات</a><a href="guides.html">الأدلة</a><a href="about.html">من نحن</a><a href="contact.html">اتصل بنا</a></nav></div></header>`;
}

function foot() {
    return `
    <div class="wrap">
        <div class="ad-row">${Array(6).fill(ad("bottom")).join("")}</div>
    </div>
    <footer>
        <div class="wrap">
            <p><a href="privacy.html">سياسة الخصوصية</a> • <a href="about.html">من نحن</a> • <a href="contact.html">اتصل بنا</a></p>
            <p class="copy">© ${new Date().getFullYear()} ${SITE.name} — جميع الحقوق محفوظة</p>
        </div>
    </footer>
    <div class="ad-anchor" id="adAnchor">
        <button class="ad-close" type="button" aria-label="إغلاق الإعلان" onclick="document.getElementById('adAnchor').remove()">×</button>
        <div class="ad" data-pos="anchor"></div>
    </div>`;
}

function shell(inner, title) {
    if (title) document.title = title + " — " + SITE.name;
    if (!document.querySelector("header.top")) {
        document.body.insertAdjacentHTML("afterbegin", head());
    }
    const side = n => `<aside class="rail"><div class="sticky">${Array(n).fill(ad("side")).join("")}</div></aside>`;
    document.getElementById("app").innerHTML = `
        <div class="wrap">${ad("top")}</div>
        <div class="layout">${side(3)}<main>${inner}</main>${side(3)}</div>`;
    if (!document.querySelector("footer")) {
        document.body.insertAdjacentHTML("beforeend", foot());
    }
}

function card(c) {
    return `
    <article class="car">
        <a class="pic" href="car.html?id=${c.id}">
            ${carPic(c)}
            <span class="badge-type">${c.type} • ${c.year}</span>
        </a>
        <div class="in">
            <h3><a href="car.html?id=${c.id}">${c.name}</a></h3>
            <p class="car-desc">${c.desc}</p>
            <div class="specs-mini">
                <span>${c.engine}</span>
                <span>${c.hp}</span>
                <span>${c.fuel}</span>
            </div>
            <div class="car-foot">
                <span class="price">${c.price}</span>
                <a class="btn btn-sm" href="car.html?id=${c.id}">التفاصيل</a>
            </div>
        </div>
    </article>`;
}

// صفحة جديدة: ينشئ الصفحة كاملة بعنوان ومحتوى
function page(title, html, extra) {
    shell(`<h2 class="sec">${title}</h2>${html}`, title);
    initAds();
    if (extra) extra();
}
