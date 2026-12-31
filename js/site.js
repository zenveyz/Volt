/* ==========================================================
   The shell of the website: the menu, the footer, the language and the light/dark theme.
   Used by index.html, map.html, drivers.html, bonus.html, partner.html and privacy.html.

   It runs in <head>, before the page is drawn. In the page:
     <script>SITE.header("map")</script>     the menu, with "map" as the current page
     <script>SITE.footer()</script>          the footer
     <script>SITE.words({uz: {...}, en: {...}})</script>
   The Russian text stands in the page itself (data-t="key"); SITE.words adds the other two languages.
   data-t-ph is a placeholder and data-t-aria a label for screen readers.
   SITE.on(fn): fn(what) runs after the language ("lang") or the theme ("theme") has changed.
   ========================================================== */
(function () {
  "use strict";
  var root = document.documentElement, PREFIX = "evweb:", LANGS = ["uz", "ru", "en"];
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(PREFIX + k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch (e) { /* private window */ } }
  };

  /* ---------- Theme and language, before the first paint (both are shared with the app) ---------- */
  var theme = store.get("theme");
  if (theme !== "light" && theme !== "dark") theme = window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  var lang = store.get("lang");
  if (LANGS.indexOf(lang) === -1) {
    lang = (navigator.languages || [navigator.language || ""]).map(function (l) { return String(l).slice(0, 2).toLowerCase(); })
      .filter(function (l) { return LANGS.indexOf(l) !== -1; })[0] || "uz";
  }
  root.setAttribute("data-theme", theme);
  root.lang = lang;
  if (lang !== "ru") {                                    // the page is written in Russian: hide it until it is translated
    root.classList.add("wait");
    setTimeout(function () { root.classList.remove("wait"); }, 4000);
  }
  function paintBar() {
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = theme === "dark" ? "#12110F" : "#F1F2F4";
  }
  paintBar();

  /* ---------- Words of the shell ---------- */
  var SHELL = {
    ru: { "s-map": "Карта", "s-drivers": "Водителям", "s-bonus": "Бонусы", "s-partner": "Партнёрам", "s-app": "Приложение", "s-open": "Открыть приложение", "s-help": "Помощь", "s-privacy": "Политика",
      "s-menu": "Меню", "s-close": "Закрыть меню", "s-theme": "Светлая или тёмная тема", "s-lang": "Язык", "s-line": "Зарядки для электромобилей в Ташкенте", "s-demo": "Демоверсия: станции, оплата и брони пока вымышленные." },
    uz: { "s-map": "Xarita", "s-drivers": "Haydovchilarga", "s-bonus": "Bonuslar", "s-partner": "Hamkorlarga", "s-app": "Ilova", "s-open": "Ilovani ochish", "s-help": "Yordam", "s-privacy": "Maxfiylik",
      "s-menu": "Menyu", "s-close": "Menyuni yopish", "s-theme": "Yorugʻ yoki tungi mavzu", "s-lang": "Til", "s-line": "Toshkentdagi elektromobil quvvatlash stansiyalari", "s-demo": "Demo versiya: stansiyalar, toʻlov va bronlar hozircha namuna." },
    en: { "s-map": "Map", "s-drivers": "Drivers", "s-bonus": "Rewards", "s-partner": "Partners", "s-app": "App", "s-open": "Open the app", "s-help": "Help", "s-privacy": "Privacy",
      "s-menu": "Menu", "s-close": "Close the menu", "s-theme": "Light or dark theme", "s-lang": "Language", "s-line": "EV charging in Tashkent", "s-demo": "Demo version: the stations, payments and bookings are made up for now." }
  };
  var own = { ru: {}, uz: {}, en: {} }, listeners = [];
  function t(key) {
    var o = own[lang], s = SHELL[lang];
    return o[key] != null ? o[key] : s[key] != null ? s[key] : own.ru[key] != null ? own.ru[key] : SHELL.ru[key];
  }

  /* ---------- Menu and footer ---------- */
  var LINKS = [["map", "map.html"], ["drivers", "drivers.html"], ["bonus", "bonus.html"], ["partner", "partner.html"]];
  // Puts the HTML where the calling <script> stands.
  function here(html) { document.currentScript.insertAdjacentHTML("afterend", html); }
  function logo() { return '<a class="logo" href="index.html">' + LOGO.word() + "</a>"; }
  function links(current) {
    return LINKS.map(function (l) {
      return '<a href="' + l[1] + '" data-t="s-' + l[0] + '"' + (l[0] === current ? ' aria-current="page"' : "") + "></a>";
    }).join("");
  }
  function langs() {
    return '<div class="langs" role="radiogroup" data-t-aria="s-lang" translate="no">' + LANGS.map(function (l) {
      return '<button type="button" role="radio" data-lang="' + l + '" aria-checked="' + (l === lang) + '">' + l.toUpperCase() + "</button>";
    }).join("") + "</div>";
  }
  var THEME = '<button type="button" class="round" data-theme-button data-t-aria="s-theme">' +
    '<svg class="sun" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>' +
    '<svg class="moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg></button>';

  function header(current) {
    here('<header class="top" id="top"><div class="bar">' + logo() +
      '<nav class="nav">' + links(current) + "</nav>" +
      '<div class="tools">' + langs() + THEME + '<a class="btn small" href="mobile/" data-t="s-app"></a></div>' +
      '<button type="button" class="round burger" id="burger" aria-haspopup="dialog" data-t-aria="s-menu"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 8.5h16M4 15.5h16"/></svg></button>' +
      "</div></header>" +
      '<dialog class="menu" id="menu" data-t-aria="s-menu"><div class="bar">' + logo() +
      '<button type="button" class="round" id="menu-close" data-t-aria="s-close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
      '<nav class="menu-links">' + links(current) + "</nav>" +
      '<div class="menu-end"><a class="btn" href="mobile/" data-t="s-open"></a><div class="menu-tools">' + langs() + THEME + "</div></div></dialog>");
    wire(document.getElementById("top"));
    fill();
    hold(current);
  }
  function footer(extra) {
    here('<footer class="foot"><div class="foot-in"><div class="foot-name">' + logo() + '<p data-t="s-line"></p></div>' +
      '<nav class="foot-links">' + links() + '</nav><nav class="foot-links"><a href="mobile/" data-t="s-open"></a><a href="mobile/#help" data-t="s-help"></a><a href="privacy.html" data-t="s-privacy"></a></nav></div>' +
      '<div class="foot-in small"><span data-t="s-demo"></span>' + (extra || "") + "</div></footer>");
    fill();
  }

  /* ---------- Words that arrive ----------
     On the content pages a heading rises line by line from behind an invisible edge and everything else follows it softly,
     each thing once, when it comes into view. Only opacity and transform move. The page is held back for a moment
     (class "hush") so that nothing is seen twice. The home page has its own story; the map only opens its panel (css/map.css). */
  var calm = !window.IntersectionObserver || !Element.prototype.animate || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  var PIECES = "h1, h2, h3, .lead, .text, .row, .hero-phone, .steps li, .pays li, .chips, .conn, .note-line, .faq details, .treat, .count, .door, .offer form, .gains > .btn, .end > .btn";
  var SOFT = "cubic-bezier(.16, 1, .3, 1)";
  function hold(current) {
    if (calm || current === "home") return;
    if (current === "map") { root.classList.add("fresh"); setTimeout(function () { root.classList.remove("fresh"); }, 1800); return; }
    root.classList.add("hush");
    var late = setTimeout(function () { root.classList.remove("hush"); }, 1500);       // never keep the page waiting longer than this
    document.addEventListener("DOMContentLoaded", function () {
      var font = document.fonts && document.fonts.load ? Promise.all([document.fonts.load("600 40px Geist", "Св"), document.fonts.load("600 40px Geist", "a")]).catch(function () {}) : null;
      Promise.race([font, new Promise(function (r) { setTimeout(r, 600); })]).then(function () {
        clearTimeout(late);
        if (root.classList.contains("hush")) arrive();
      });
    });
  }
  function arrive() {
    var all = Array.prototype.filter.call(document.querySelectorAll("main :is(" + PIECES + ")"), function (e) { return !e.parentElement.closest(PIECES); });
    var seen = new IntersectionObserver(function (list) {
      var turn = 0;
      list.forEach(function (x) {
        var past = !x.isIntersecting && x.boundingClientRect.height && x.boundingClientRect.bottom < 0;
        if (!x.isIntersecting && !past) return;
        seen.unobserve(x.target);
        x.target.classList.remove("unseen");
        if (past) return;                                                             // already scrolled by: simply there
        if (/^H[12]$/.test(x.target.tagName)) turn += lines(x.target, turn * 70);
        else x.target.animate([{ opacity: 0, transform: "translateY(26px)" }, {}], { duration: 900, delay: Math.min(turn++, 9) * 70, easing: SOFT, fill: "backwards" });
      });
    }, { rootMargin: "0px 0px -7% 0px" });
    all.forEach(function (e) { e.classList.add("unseen"); seen.observe(e); });
    root.classList.remove("hush");
  }
  // Splits a heading into words, lets them rise line after line, and puts the plain text back. Returns the number of lines.
  function lines(el, delay) {
    var text = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n, words = [], row = -1, y = null, last;
    while ((n = walk.nextNode())) text.push(n);
    var plain = el.innerHTML;
    text.forEach(function (node) {
      var f = document.createDocumentFragment();
      node.data.split(/([ \t\n]+)/).forEach(function (part) {
        if (!part.trim()) { f.append(part); return; }
        var edge = document.createElement("span"), word = document.createElement("span");
        edge.className = "edge"; word.textContent = part; edge.append(word); f.append(edge); words.push(edge);
      });
      node.replaceWith(f);
    });
    if (!words.length) return 1;
    words.map(function (w) { if (y === null || Math.abs(w.offsetTop - y) > 8) { row++; y = w.offsetTop; } return row; }).forEach(function (r, i) {
      last = words[i].firstChild.animate([{ transform: "translateY(112%)" }, { transform: "none" }], { duration: 1000, delay: delay + r * 110, easing: SOFT, fill: "backwards" });
    });
    last.onfinish = function () { if (el.contains(words[0])) el.innerHTML = plain; };     // the language may have changed meanwhile
    return row + 1;
  }

  /* The menu steps aside on the way down and comes back on the way up. */
  function wire(top) {
    var menu = document.getElementById("menu"), last = window.scrollY, away = false;
    document.getElementById("burger").addEventListener("click", function () { menu.showModal(); });
    document.getElementById("menu-close").addEventListener("click", function () { menu.close(); });
    window.addEventListener("resize", function () { if (menu.open && innerWidth > 960) menu.close(); });
    function over() { top.classList.toggle("over", window.scrollY > 24); }
    over();
    window.addEventListener("scroll", function () {
      over();
      var y = window.scrollY, hide = y < 120 ? false : y > last + 6 ? true : y < last - 6 ? false : away;
      if (Math.abs(y - last) > 6 || y < 120) last = y;
      if (hide !== away) { away = hide; top.classList.toggle("away", away); }
    }, { passive: true });
    top.addEventListener("focusin", function () { away = false; top.classList.remove("away"); });     // reached with the keyboard
  }
  document.addEventListener("click", function (e) {
    var l = e.target.closest ? e.target.closest("[data-lang]") : null;
    if (l) { if (l.dataset.lang !== lang) setLang(l.dataset.lang); return; }
    if (e.target.closest && e.target.closest("[data-theme-button]")) setTheme(theme === "dark" ? "light" : "dark");
  });

  /* ---------- Putting the words in ---------- */
  function fill() {
    document.querySelectorAll("[data-t]").forEach(function (el) {
      var k = el.getAttribute("data-t");
      if (own.ru[k] == null && SHELL.ru[k] == null) { if (!el.innerHTML.trim()) return; own.ru[k] = el.innerHTML.trim(); }      // the page's own Russian text
      var v = t(k);
      if (v != null && el.innerHTML !== v) el.innerHTML = v;
    });
    [["data-t-ph", "placeholder"], ["data-t-aria", "aria-label"]].forEach(function (a) {
      document.querySelectorAll("[" + a[0] + "]").forEach(function (el) {
        var k = el.getAttribute(a[0]);
        if (own.ru[k] == null && SHELL.ru[k] == null && el.hasAttribute(a[1])) own.ru[k] = el.getAttribute(a[1]);
        var v = t(k);
        if (v != null) el.setAttribute(a[1], v);
      });
    });
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.setAttribute("aria-checked", String(b.dataset.lang === lang)); });
    // Pictures of the phone exist for every language and theme, the others for every theme.
    document.querySelectorAll("img[data-src]").forEach(function (i) {
      var src = i.getAttribute("data-src").replace("{theme}", theme).replace("{lang}", lang);
      if (i.getAttribute("src") !== src) i.src = src;
    });
  }
  function title() { if (own.ru.title != null) document.title = t("title") + " · Kosmic"; }
  function words(more) {
    LANGS.forEach(function (l) { if (more && more[l]) Object.assign(own[l], more[l]); });
    if (own.ru.title == null) own.ru.title = document.title.replace(/ · Kosmic$/, "");
    fill();
    title();
    root.classList.remove("wait");
  }
  function tell(what) { listeners.forEach(function (fn) { fn(what); }); }
  function setLang(l) {
    lang = SITE.lang = l;
    store.set("lang", l);
    root.lang = l;
    fill();
    title();
    tell("lang");
  }
  function setTheme(next) {
    theme = SITE.theme = next;
    store.set("theme", next);
    root.setAttribute("data-theme", next);
    paintBar();
    fill();
    tell("theme");
  }

  var SITE = window.SITE = { lang: lang, theme: theme, store: store, t: t, header: header, footer: footer, words: words, fill: fill, on: function (fn) { listeners.push(fn); } };
})();
