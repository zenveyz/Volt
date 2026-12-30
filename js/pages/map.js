/* The website's map (map.html): the stations in a list and on the map, filters, one station's card.
   Statuses, distances and driver reports come from js/app.js, the map's colours from js/map-style.js.
   map.html?station=city opens a station, map.html?conn=gbt,type2 sets the connector filter. */
(function () {
  "use strict";
  var A = window.APP, S = window.STATIONS, C = window.CONNECTORS, SITE = window.SITE;
  var $ = function (id) { return document.getElementById(id); };
  var T = {
    ru: { title: "Карта зарядок", free: function (n) { return n + " свободно"; }, busy: function (n) { return "Через " + n + " мин"; }, off: "Не работает", none: "Другой разъём", kw: "кВт", min: "мин", km: "км",
      from: "от вас", centre: "от центра", count: function (n) { return n + (n % 10 === 1 && n % 100 !== 11 ? " станция" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? " станции" : " станций"); }, order: "сначала ближние",
      empty: "Ничего не нашлось. Попробуйте убрать фильтры.", clear: "Сбросить фильтры", back: "Все станции", way: "Маршрут", app: "Открыть в приложении", book: "Забронировать в приложении", yandex: "Яндекс Карты", google: "Google Maps",
      bay: "место", isfree: "Свободно", isbusy: function (n) { return "Ещё " + n + " мин"; }, isoff: "Не работает", hours: "Работает", price: "Цена", per: "сум за кВт·ч", near: "Рядом", check: "Проверка", ask: "Вы сейчас здесь? Как работает станция?",
      ok: "Работает", rbusy: "Занято", broken: "Сломана", thanks: "Спасибо! Отметили.", warn: "Водители сообщили, что станция сломана. Проверьте, прежде чем ехать.", nogeo: "Место не определилось. Расстояния считаем от центра.", you: "Показываем зарядки рядом с вами" },
    uz: { title: "Stansiyalar xaritasi", free: function (n) { return n + " ta boʻsh"; }, busy: function (n) { return n + " daqiqada"; }, off: "Ishlamayapti", none: "Boshqa ulagich", kw: "kVt", min: "daq", km: "km",
      from: "sizdan", centre: "markazdan", count: function (n) { return n + " ta stansiya"; }, order: "avval yaqinlari",
      empty: "Hech narsa topilmadi. Filtrlarni olib tashlab koʻring.", clear: "Filtrlarni tozalash", back: "Barcha stansiyalar", way: "Yoʻnalish", app: "Ilovada ochish", book: "Ilovada bron qilish", yandex: "Yandex Xarita", google: "Google Maps",
      bay: "joy", isfree: "Boʻsh", isbusy: function (n) { return "Yana " + n + " daq"; }, isoff: "Ishlamayapti", hours: "Ish vaqti", price: "Narxi", per: "soʻm / kVt·soat", near: "Yaqinida", check: "Tekshiruv", ask: "Hozir shu yerdamisiz? Stansiya qanday ishlayapti?",
      ok: "Ishlayapti", rbusy: "Band", broken: "Buzilgan", thanks: "Rahmat! Belgilab qoʻydik.", warn: "Haydovchilar stansiya buzuqligini xabar qilgan. Borishdan oldin tekshiring.", nogeo: "Joylashuv aniqlanmadi. Masofa markazdan hisoblanadi.", you: "Sizga yaqin stansiyalar koʻrsatilmoqda" },
    en: { title: "Charger map", free: function (n) { return n + " free"; }, busy: function (n) { return "In " + n + " min"; }, off: "Not working", none: "Other connector", kw: "kW", min: "min", km: "km",
      from: "from you", centre: "from the centre", count: function (n) { return n + (n === 1 ? " station" : " stations"); }, order: "nearest first",
      empty: "Nothing found. Try removing the filters.", clear: "Clear the filters", back: "All stations", way: "Directions", app: "Open in the app", book: "Book in the app", yandex: "Yandex Maps", google: "Google Maps",
      bay: "bay", isfree: "Free", isbusy: function (n) { return n + " min left"; }, isoff: "Not working", hours: "Open", price: "Price", per: "so'm per kWh", near: "Nearby", check: "Checked", ask: "Are you here now? How is the station?",
      ok: "Works", rbusy: "Busy", broken: "Broken", thanks: "Thanks! We noted it.", warn: "Drivers reported this station as broken. Check before you drive there.", nogeo: "Your location is not available. Distances are from the centre.", you: "Showing chargers near you" }
  };
  SITE.words({
    ru: { title: T.ru.title },
    uz: { title: T.uz.title, h1: "Stansiya topish", search: "Stansiya yoki tuman", ffree: "Boʻsh", ffast: "100 kVt dan", conn: "Ulagich", near: "Yaqin atrofda", zin: "Yaqinroq", zout: "Uzoqroq", demo: "Stansiyalar hozircha namuna.", nomap: "Xaritaga internet kerak. Stansiyalar roʻyxati usiz ham ishlaydi." },
    en: { title: T.en.title, h1: "Find a charger", search: "Station or district", ffree: "Free", ffast: "100 kW and up", conn: "Connector", near: "Near me", zin: "Zoom in", zout: "Zoom out", demo: "The stations are made up for now.", nomap: "The map needs the internet. The list of stations works without it." }
  });
  var t = T[SITE.lang], ALL = Object.keys(C);
  SITE.on(function (what) { if (what === "lang") location.reload(); else if (map && ready) MAPSTYLE.paint(map, SITE.theme === "dark"); });

  /* ---------- State ---------- */
  var saved = A.store.get("car", null), asked = (A.qs("conn") || "").split(",").filter(function (c) { return C[c]; });
  var f = { free: false, fast: false, q: "", conns: asked.length ? asked : saved && saved.conns ? saved.conns.filter(function (c) { return C[c]; }) : [] };
  var here = A.here(), located = !!A.store.get("here", null), sel = null, sent = {}, map = null, everything = null, ready = false, pins = {}, you = null;
  var num = function (n) { return A.dec(n, n < 10 ? 1 : 0); };
  var status = function (st) { return A.status(st, { conns: f.conns.length ? f.conns : ALL }); };
  var far = function (st) { return A.distanceKm(here, st); };
  function word(s) { return s.kind === "free" ? t.free(s.free.length) : s.kind === "busy" ? t.busy(s.eta) : t[s.kind]; }
  function shown() {
    return S.filter(function (st) {
      var s = status(st);
      if (s.kind === "none" || f.free && s.kind !== "free" || f.fast && A.maxKw(st) < 100) return false;
      return !f.q || (st.name + " " + st.district + " " + A.t(st.name) + " " + A.t(st.district)).toLowerCase().indexOf(f.q) !== -1;
    }).sort(function (a, b) { return far(a) - far(b); });
  }

  /* ---------- List ---------- */
  function list() {
    var items = shown();
    $("found").textContent = t.count(items.length) + (items.length > 1 ? ", " + t.order : "");
    $("list").innerHTML = items.map(function (st) {
      var s = status(st);
      return '<button type="button" class="station" data-id="' + A.esc(st.id) + '"><b>' + A.esc(A.t(st.name)) + '</b><span class="is k-' + s.kind + '">' + word(s) + "</span><i>" +
        num(far(st)) + " " + t.km + " " + (located ? t.from : t.centre) + ", " + (SITE.lang === "en" ? "up to " : SITE.lang === "ru" ? "до " : "") + A.maxKw(st) + " " + t.kw + (SITE.lang === "uz" ? " gacha" : "") + "</i></button>";
    }).join("") || '<div class="none"><p>' + t.empty + '</p><button type="button" class="btn small soft" data-clear>' + t.clear + "</button></div>";
  }

  /* ---------- One station ---------- */
  function card() {
    var st = sel && A.stationById(sel), box = $("card");
    $("finder").hidden = !!st;
    box.hidden = !st;
    if (!st) { box.innerHTML = ""; return; }
    var s = status(st), to = st.lat + "," + st.lng, price = A.config.pricePerKwh;
    box.innerHTML = '<button type="button" class="back" data-back><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>' + t.back + "</button>" +
      '<h2 tabindex="-1">' + A.esc(A.t(st.name)) + '</h2><p class="place">' + A.esc(A.t(st.district)) + ", " + num(far(st)) + " " + t.km + " " + (located ? t.from : t.centre) + "</p>" +
      '<span class="is k-' + s.kind + '">' + word(s) + "</span>" + (s.warn ? '<p class="warn">' + t.warn + "</p>" : "") +
      '<div class="go"><a class="btn" href="mobile/#' + (s.kind === "busy" ? "book" : "station") + "/" + encodeURIComponent(st.id) + '">' + (s.kind === "busy" ? t.book : t.app) + "</a>" +
        '<div class="two"><a class="btn soft" target="_blank" rel="noopener" href="https://yandex.uz/maps/?rtext=~' + encodeURIComponent(to) + '&amp;rtt=auto">' + t.yandex + "</a>" +
        '<a class="btn soft" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&amp;destination=' + encodeURIComponent(to) + '">' + t.google + "</a></div></div>" +
      '<ul class="bays">' + st.connectors.map(function (c) {
        return "<li><span><b>" + C[c.type].name + "</b><small>" + c.kw + " " + t.kw + " " + C[c.type].current + ", " + t.bay + " " + c.bay + '</small></span><span class="is k-' + c.state + '">' +
          (c.state === "free" ? t.isfree : c.state === "busy" ? t.isbusy(c.eta || 30) : t.isoff) + "</span></li>";
      }).join("") + "</ul>" +
      '<dl class="facts"><dt>' + t.hours + "</dt><dd>" + A.esc(A.t(st.hours)) + "</dd>" + (price ? "<dt>" + t.price + "</dt><dd>" + A.fmt(price) + " " + t.per + "</dd>" : "") +
        (st.amenities && st.amenities.length ? "<dt>" + t.near + "</dt><dd>" + st.amenities.map(function (a) { return A.esc(A.t(a)); }).join(", ") + "</dd>" : "") +
        "<dt>" + t.check + "</dt><dd>" + A.esc(A.t(A.checkedText(st))) + "</dd></dl>" +
      '<div class="ask">' + (sent[st.id] ? "<p>" + t.thanks + "</p>" : "<p>" + t.ask + '</p><div class="chips">' + [["ok", t.ok], ["busy", t.rbusy], ["broken", t.broken]].map(function (r) {
        return '<button type="button" class="chip" data-report="' + r[0] + '">' + r[1] + "</button>";
      }).join("") + "</div>") + "</div>";
  }
  function open(id, fly) {
    var was = sel;
    sel = id;
    card(); draw();
    history.replaceState(null, "", id ? "?station=" + encodeURIComponent(id) : location.pathname);
    $("side").scrollTop = 0;
    if (id) {
      if (innerWidth <= 820) scrollTo({ top: Math.max(0, $("side").offsetTop - innerHeight * .42), behavior: "smooth" });
      $("card").querySelector("h2").focus({ preventScroll: true });
      if (map && fly) { var st = A.stationById(id); map.flyTo({ center: [st.lng, st.lat], zoom: Math.max(map.getZoom(), 13), padding: room(), duration: 800 }); }
    } else if (was) {
      list();
      if (everything) everything(700);
      var row = $("list").querySelector('[data-id="' + was + '"]');
      if (row) row.focus({ preventScroll: true });
    }
  }

  /* ---------- Map ---------- */
  // The part of the map under the menu and the panel does not count.
  function room() { var w = innerWidth > 820; return { top: 132, bottom: w ? 50 : 60, right: w ? 90 : 40, left: w ? $("side").getBoundingClientRect().right + 50 : 40 }; }
  function draw() {
    if (!map) return;
    var on = shown().map(function (st) { return st.id; });
    S.forEach(function (st) {
      var s = status(st), p = pins[st.id];
      if (!p) {
        var el = document.createElement("button");
        el.type = "button";
        el.addEventListener("click", function (e) { e.stopPropagation(); open(st.id, true); });
        p = pins[st.id] = new maplibregl.Marker({ element: el }).setLngLat([st.lng, st.lat]).addTo(map);
      }
      var n = p.getElement(), hide = on.indexOf(st.id) === -1 && s.kind !== "none" && st.id !== sel;
      ["free", "busy", "off", "none"].forEach(function (k) { n.classList.toggle("k-" + k, k === s.kind); });
      n.classList.add("pin");
      n.classList.toggle("sel", st.id === sel);
      n.hidden = hide; n.style.display = hide ? "none" : "";
      n.setAttribute("aria-label", A.t(st.name) + ", " + word(s));
      n.innerHTML = "<span>" + (s.kind === "none" && st.id !== sel ? "" : s.kind === "busy" ? s.eta + " " + t.min : s.kind === "off" ? t.off : A.maxKw(st) + " " + t.kw) + "</span>";
    });
  }
  function startMap() {
    if (!window.maplibregl) { $("map-off").hidden = false; return; }
    try {
      map = new maplibregl.Map({ container: "map", style: MAPSTYLE.url, center: [here.lng, here.lat], zoom: 11, minZoom: 9, maxZoom: 18, attributionControl: false, dragRotate: false, pitchWithRotate: false, cooperativeGestures: innerWidth <= 820 && "ontouchstart" in window,
        locale: { "CooperativeGesturesHandler.MobileHelpText": { ru: "Двигайте карту двумя пальцами", uz: "Xaritani ikki barmoq bilan suring", en: "Move the map with two fingers" }[SITE.lang] } });
    } catch (e) { map = null; $("map-off").hidden = false; return; }           // no WebGL: the list still works
    map.touchZoomRotate.disableRotation();
    map.on("style.load", function () { ready = true; MAPSTYLE.paint(map, SITE.theme === "dark"); MAPSTYLE.labels(map, SITE.lang); });
    map.addControl(new maplibregl.AttributionControl({ compact: innerWidth <= 820 }), "bottom-right");
    var dot = document.createElement("div"); dot.className = "you"; dot.hidden = !located;
    you = new maplibregl.Marker({ element: dot }).setLngLat([here.lng, here.lat]).addTo(map);
    draw();
    var b = new maplibregl.LngLatBounds();
    S.forEach(function (st) { b.extend([st.lng, st.lat]); });
    everything = function (ms) { map.fitBounds(b, { padding: room(), duration: ms, maxZoom: 14 }); };
    everything(0);
  }

  /* ---------- Buttons ---------- */
  function refresh() { list(); draw(); }
  function chips() {
    $("conns").innerHTML = ALL.map(function (c) { return '<button type="button" class="chip" data-conn="' + c + '" translate="no" aria-pressed="' + (f.conns.indexOf(c) !== -1) + '">' + C[c].name + "</button>"; }).join("");
    $("filters").querySelectorAll("[data-f]").forEach(function (b) { b.setAttribute("aria-pressed", String(f[b.dataset.f])); });
  }
  $("filters").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.f) f[b.dataset.f] = !f[b.dataset.f];
    else { var i = f.conns.indexOf(b.dataset.conn); if (i === -1) f.conns.push(b.dataset.conn); else f.conns.splice(i, 1); }
    b.setAttribute("aria-pressed", String(b.dataset.f ? f[b.dataset.f] : f.conns.indexOf(b.dataset.conn) !== -1));
    refresh();
  });
  $("q").addEventListener("input", function () { f.q = this.value.trim().toLowerCase(); refresh(); });
  $("list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-id]");
    if (b) open(b.dataset.id, true);
    else if (e.target.closest("[data-clear]")) { f = { free: false, fast: false, q: "", conns: [] }; $("q").value = ""; chips(); refresh(); $("q").focus(); }
  });
  $("card").addEventListener("click", function (e) {
    if (e.target.closest("[data-back]")) { open(null); return; }
    var b = e.target.closest("[data-report]");
    if (!b) return;
    var id = sel, all = $("card").querySelectorAll("[data-report]");
    all.forEach(function (x) { x.disabled = true; });
    A.report(id, b.dataset.report).then(function (ok) {
      if (ok) { sent[id] = true; list(); draw(); if (sel === id) card(); } else all.forEach(function (x) { x.disabled = false; });
    });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && sel && !document.querySelector("dialog[open]")) open(null); });
  $("zin").addEventListener("click", function () { if (map) map.zoomIn(); });
  $("zout").addEventListener("click", function () { if (map) map.zoomOut(); });
  $("locate").addEventListener("click", function () {
    if (!navigator.geolocation) { A.toast(t.nogeo); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      here = { lat: p.coords.latitude, lng: p.coords.longitude, label: "your location" };
      located = true;
      A.store.set("here", here);
      if (you) { you.setLngLat([here.lng, here.lat]); you.getElement().hidden = false; }
      if (map) map.flyTo({ center: [here.lng, here.lat], zoom: 13, padding: room(), duration: 900 });
      refresh(); card();
      A.toast(t.you);
    }, function () { A.toast(t.nogeo); }, { timeout: 8000, maximumAge: 60000 });
  });

  chips(); list(); startMap();
  var first = A.qs("station");
  if (first && S.some(function (st) { return st.id === first; })) { open(first, false); if (map) { var st = A.stationById(first); map.jumpTo({ center: [st.lng, st.lat], zoom: 13, padding: room() }); } }
  // Other drivers' reports, when the site runs on its server.
  if (A.online) setInterval(function () { A.refreshStations().then(function (ok) { if (ok) { list(); draw(); } }); }, 30000);
})();
