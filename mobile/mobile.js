/* ==========================================================
   Volt — mobile website.
   One page, several screens, switched by the address:
     #map              map + nearby list
     #station/city     station details (bottom sheet)
     #charging         live charging session (#charging/city starts one)
     #wallet, #profile
     #scan             start charging with the code printed on a charger
   Shared code (stations, reports, wallet, toasts) comes from ../js/app.js.
   ========================================================== */
(function () {
  "use strict";
  var A = window.APP, S = window.STATIONS, C = window.CONNECTORS;
  var $ = function (id) { return document.getElementById(id); };

  var car = A.car();
  var here = A.here();
  var favs = A.store.get("favs", []);
  var sent = {};                                     // stations reported during this visit
  var filters = { avail: false, fast: false, q: "" };
  var map = null, markers = {}, me = null;
  var selected = null;                               // station shown in the sheet
  var chargeTimer = null;

  var RING = 766.5;                                  // circumference of the charging ring

  var ICON = {
    nav: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m3 11 18-8-8 18-2-8-8-2z"/></svg>',
    clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };
  function heart(on) {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (on ? "#E5484D" : "none") + '" stroke="' + (on ? "#E5484D" : "currentColor") + '" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/></svg>';
  }
  function checkIcon(fresh) {
    return '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="' + (fresh ? "#15A05A" : "#A1A1A6") + '"/><path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /* ---------- Helpers ---------- */
  function dist(st) { return A.distanceKm(here, st); }
  function types(st) {
    var seen = [];
    st.connectors.forEach(function (c) { var n = C[c.type].name; if (seen.indexOf(n) === -1) seen.push(n); });
    return seen.join(", ");
  }
  function findStation(id) {
    for (var i = 0; i < S.length; i++) if (S[i].id === id) return S[i];
    return null;
  }
  function visible() {
    return S.filter(function (st) {
      var s = A.status(st, car);
      if (s.kind === "none") return false;
      if (filters.avail && s.kind !== "free") return false;
      if (filters.fast && A.maxKw(st) < 100) return false;
      if (filters.q && (st.name + " " + st.district + " " + st.id + " " + A.t(st.name) + " " + A.t(st.district)).toLowerCase().indexOf(filters.q) === -1) return false;
      return true;
    }).sort(function (a, b) { return dist(a) - dist(b); });
  }
  function go(hash) {
    if (location.hash === hash) route(); else location.hash = hash;
  }

  /* ---------- Screens ---------- */
  var VIEWS = ["map", "charging", "wallet", "profile"];
  var currentView = null;
  function showView(name) {
    VIEWS.forEach(function (v) { $("view-" + v).classList.toggle("hidden", v !== name); });
    document.querySelectorAll(".tabbar [data-tab]").forEach(function (a) {
      if (a.dataset.tab === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    currentView = name;
    moveBubble(name);
    if (name === "map") snapTo(snapName, true);         // sizes are only known while the map screen shows
    if (name === "map" && map) setTimeout(function () { map.resize(); }, 60);
  }

  /* ---------- Glass tab bar: draggable pill ----------
     The white pill behind the active tab is moved by three springs: x (position), w (width) and
     g (0 = resting, 1 = held: a little bigger). Springs overshoot and settle, so it wobbles like a drop,
     and it stretches along the motion when it moves fast. Drag it along the bar to switch tabs. */
  var bubble = $("tab-bubble");
  var tabbar = document.querySelector(".tabbar");
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tabbar [data-tab]"));
  var settleTimer = null, lastTab = null, drag = null, skipClick = false;
  var GROW = 5;                                         // a held pill is this much bigger on each side
  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SPRING = calm
    ? { x: [900, 60], w: [900, 60], g: [900, 60] }      // reduced motion: quick, no bounce
    : { x: [380, 24], w: [520, 26], g: [330, 21] };     // [stiffness, damping]: a little overshoot = liquid
  var SP = { x: { p: 0, v: 0, t: 0 }, w: { p: 0, v: 0, t: 0 }, g: { p: 0, v: 0, t: 0 } };
  var raf = 0, lastT = 0;

  function render() {
    var grow = GROW * SP.g.p;
    var stretch = Math.min(Math.abs(SP.x.v) / 4000, 0.2);    // fast moves pull the drop longer and thinner
    bubble.style.width = Math.max(24, SP.w.p + grow * 2) + "px";
    bubble.style.top = bubble.style.bottom = (6 - grow * 0.6) + "px";
    bubble.style.transform = "translate3d(" + (SP.x.p - grow) + "px,0,0) scale(" + (1 + stretch) + "," + (1 - stretch * 0.6) + ")";
  }
  function step(dt) {
    ["x", "w", "g"].forEach(function (k) {
      var s = SP[k], kd = SPRING[k];
      s.v += (kd[0] * (s.t - s.p) - kd[1] * s.v) * dt;  // spring pull minus friction
      s.p += s.v * dt;
    });
  }
  function resting() {
    return Math.abs(SP.x.t - SP.x.p) < 0.3 && Math.abs(SP.x.v) < 4 &&
      Math.abs(SP.w.t - SP.w.p) < 0.3 && Math.abs(SP.w.v) < 4 &&
      Math.abs(SP.g.t - SP.g.p) < 0.003 && Math.abs(SP.g.v) < 0.02;
  }
  function snap() { ["x", "w", "g"].forEach(function (k) { SP[k].p = SP[k].t; SP[k].v = 0; }); render(); }
  function frame(now) {
    var dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
    lastT = now;
    for (var n = Math.ceil(dt / 0.004), i = 0; i < n; i++) step(dt / n);   // small steps keep it stable
    if (resting() && !drag) { snap(); raf = 0; return; }
    render();
    raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function aim(x, w, g) { SP.x.t = x; SP.w.t = w; SP.g.t = g; kick(); }

  function pillOn(link, g) { aim(link.offsetLeft, link.offsetWidth, g || 0); }
  function activeLink() { return document.querySelector('.tabbar [data-tab="' + currentView + '"]'); }
  function markUnder(link) { tabs.forEach(function (t) { t.classList.toggle("under", t === link); }); }
  function settle() {                                   // back to a calm pill on the active tab
    bubble.classList.remove("held");
    markUnder(null);
    var link = activeLink();
    if (link) pillOn(link);
  }
  // Moves the pill to a tab. On the way to a new tab it puffs up a little, then calms down.
  function moveBubble(name) {
    if (!bubble) return;
    var link = document.querySelector('.tabbar [data-tab="' + name + '"]');
    if (!link) { bubble.classList.add("off"); return; }
    bubble.classList.remove("off");
    var first = lastTab === null;
    var travel = !first && lastTab !== name;
    lastTab = name;
    if (drag) return;                                   // the finger is in charge
    clearTimeout(settleTimer);
    if (first) { pillOn(link); snap(); return; }        // first placement: no slide
    if (travel) {
      pillOn(link, 1);
      settleTimer = setTimeout(settle, 260);
    } else {
      pillOn(link);
    }
  }
  window.addEventListener("resize", function () {
    if (currentView && bubble && !drag) { settle(); snap(); }
  });

  function nearestTab(clientX) {
    var best = null, bestD = Infinity;
    tabs.forEach(function (t) {
      var r = t.getBoundingClientRect(), d = Math.abs(clientX - (r.left + r.width / 2));
      if (d < bestD) { bestD = d; best = t; }
    });
    return best;
  }
  function followFinger(clientX) {                      // the pill chases the finger on a spring
    var bar = tabbar.getBoundingClientRect();
    var w = tabs[0].offsetWidth;
    var x = clientX - bar.left - tabbar.clientLeft - w / 2;
    var lo = tabs[0].offsetLeft, hi = tabs[tabs.length - 1].offsetLeft;
    if (x < lo) x = lo - Math.sqrt(lo - x) * 2;         // past the ends it resists, like a rubber band
    if (x > hi) x = hi + Math.sqrt(x - hi) * 2;
    aim(x, w, 1);
    markUnder(nearestTab(clientX));
  }
  if (bubble && tabbar) {
    tabbar.addEventListener("pointerdown", function (e) {
      if (e.button > 0 || !e.target.closest("[data-tab]")) return;   // the center scan button keeps working normally
      clearTimeout(settleTimer);
      drag = { id: e.pointerId, startX: e.clientX, moved: false };
      bubble.classList.add("held");
      followFinger(e.clientX);
    });
    tabbar.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.abs(e.clientX - drag.startX) > 6) {
        drag.moved = true;
        try { tabbar.setPointerCapture(e.pointerId); } catch (err) { /* not supported: still works */ }
      }
      if (drag.moved) followFinger(e.clientX);
    });
    var endDrag = function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var moved = drag.moved;
      drag = null;
      if (moved && e.type === "pointerup") {
        var link = nearestTab(e.clientX);
        skipClick = true;                                // the click after a slide must not open another tab
        setTimeout(function () { skipClick = false; }, 400);
        if (link) {
          pillOn(link, 1);                               // glide onto the tab, then calm down
          settleTimer = setTimeout(settle, 220);
          if (link.getAttribute("href") !== location.hash) location.hash = link.getAttribute("href");
          return;
        }
      }
      settleTimer = setTimeout(settle, 160);
    };
    tabbar.addEventListener("pointerup", endDrag);
    tabbar.addEventListener("pointercancel", endDrag);
    tabbar.addEventListener("click", function (e) {
      if (skipClick && e.target.closest("[data-tab]")) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }
  function closeSheets() {
    $("station-overlay").classList.add("hidden");
    $("coupon-overlay").classList.add("hidden");
    $("scan-overlay").classList.add("hidden");
    closeCamera();
  }

  /* ---------- Nearby list ---------- */
  function renderList() {
    var items = visible();
    var freeNow = items.filter(function (st) { return A.status(st, car).kind === "free"; }).length;
    $("count").innerHTML = '<span class="free-dot"></span><b>' + freeNow + " free now</b> · " + items.length + (items.length === 1 ? " fits" : " fit") + " your car";
    if (!items.length) {
      $("list").innerHTML = '<div class="empty"><strong>No stations match</strong><span class="t-sub">Try another search or clear the filters.</span>' +
        '<button type="button" class="btn btn-dark sm" data-clear>Clear filters</button></div>';
      return;
    }
    // Row: power on the left; name and availability on top; distance and connectors below.
    $("list").innerHTML = items.map(function (st) {
      var s = A.status(st, car);
      var avail = s.kind === "free" ? s.free.length + " of " + s.fit.length + " free" :
        s.kind === "busy" ? "~" + s.eta + " min wait" : "Offline";
      return '<a class="st-row" href="#station/' + st.id + '">' +
        '<span class="st-kw"><strong>' + A.maxKw(st) + "</strong>kW</span>" +
        '<span class="st-main">' +
          '<span class="st-top"><span class="st-name">' + A.esc(st.name) + "</span>" +
            '<span class="st-avail k-' + s.kind + '"><i></i>' + avail + "</span></span>" +
          '<span class="st-meta"><span class="st-dist">' + A.km(dist(st)) + " km</span> · " + types(st) + "</span>" +
          (s.warn ? '<span class="st-warn">Drivers report a problem</span>' : "") +
        "</span></a>";
    }).join("");
  }

  /* ---------- Map ----------
     Vector map from OpenFreeMap (free, no key), drawn by MapLibre. Both themes use the detailed
     "Liberty" style, recoloured with our own palette ("Apple Maps" look): warm and colourful by day,
     blue-graphite at night, so parks, water and main roads stay visible in the dark too.
     Switching the theme repaints the map in place. Pins are HTML: a pill with power and a status dot. */
  var MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
  var PALETTE = {
    light: {
      land: "#F2EFE9", resid: "#ECE7DF", park: "#CDE6B8", parkLine: "#B9DBA0", wood: "#C4E0AE",
      ice: "#E6EEF0", pitch: "#D6E8C6", hospital: "#F6E1E1", school: "#EFEBD9", sand: "#F2EAC9",
      aeroway: "#E6E2DA", runway: "#F7F5F1", water: "#A8D3F0",
      minor: "#FFFFFF", minorCasing: "#DCD6CC", path: "#FFFFFF", secondary: "#FFF3C4", major: "#FFE08A",
      motorway: "#FFC970", majorCasing: "#E3B65E", rail: "#C9C4BB",
      bldg: "#E4DFD6", bldgLine: "#D6D0C5", boundary: "#A9A49A",
      waterLabel: "#3D6E9C", poiText: "#6B6A64", roadLabel: "#6B6A64", placeLabel: "#2E2D2A", transit: "#2E5A80",
      halo: "#FFFFFF", relief: 1, shield: 1, pattern: 1
    },
    dark: {
      land: "#1E2230", resid: "#222738", park: "#1F3B2C", parkLine: "#24432F", wood: "#1E3828",
      ice: "#2A3140", pitch: "#223D2E", hospital: "#33242B", school: "#2A2A33", sand: "#2F2C25",
      aeroway: "#262B3A", runway: "#313748", water: "#0F2D4A",
      minor: "#343B4D", minorCasing: "#1A1E2B", path: "#2C3242", secondary: "#4B5062", major: "#6E5B32",
      motorway: "#8A6B32", majorCasing: "#3D331F", rail: "#3A4152",
      bldg: "#2A3042", bldgLine: "#232838", boundary: "#4A5268",
      waterLabel: "#6E9BC8", poiText: "#8F98AA", roadLabel: "#A3ABBA", placeLabel: "#E3E7EF", transit: "#7FA8D9",
      halo: "#1E2230", relief: 0.25, shield: 0.6, pattern: 0.08
    }
  };
  var styleReady = false;
  // Which colours one layer of the Liberty style gets from the palette (null = leave it as it is).
  function paintFor(l, c) {
    var id = l.id, v;
    if (l.type === "background") return { "background-color": c.land };
    if (l.type === "raster") return { "raster-opacity": c.relief };
    if (l.type === "fill-extrusion") return { "fill-extrusion-color": c.bldg };
    if (l.type === "symbol") {
      if (/shield/.test(id)) return { "icon-opacity": c.shield, "text-opacity": c.shield };   // road number signs: dimmer at night
      if (/arrow/.test(id)) return null;
      v = /^water/.test(id) ? c.waterLabel : /^label_/.test(id) ? c.placeLabel : /^highway-name/.test(id) ? c.roadLabel :
        /transit/.test(id) ? c.transit : c.poiText;
      return { "text-color": v, "text-halo-color": c.halo };
    }
    if (l.type === "fill") {
      if (id === "water") return { "fill-color": c.water };
      if (id === "building") return { "fill-color": c.bldg, "fill-outline-color": c.bldgLine };
      if (id === "park") return { "fill-color": c.park, "fill-outline-color": c.parkLine };
      v = {
        landuse_residential: c.resid, landcover_wood: c.wood, landcover_grass: c.park, landcover_ice: c.ice,
        landuse_pitch: c.pitch, landuse_track: c.pitch, landuse_cemetery: c.pitch, landuse_hospital: c.hospital,
        landuse_school: c.school, landcover_sand: c.sand, aeroway_fill: c.aeroway
      }[id];
      if (v) return { "fill-color": v };
      return l.paint && l.paint["fill-pattern"] ? { "fill-opacity": c.pattern } : null;   // hatched areas: faint at night
    }
    if (l.type === "line") {
      if (/^waterway/.test(id)) v = c.water;
      else if (id === "park_outline") v = c.parkLine;
      else if (/^aeroway/.test(id)) v = c.runway;
      else if (/^boundary/.test(id)) v = c.boundary;
      else if (/rail/.test(id)) v = c.rail;
      else if (/_casing$/.test(id)) v = /service_track|street|minor|path/.test(id) ? c.minorCasing : c.majorCasing;
      else if (/path_pedestrian/.test(id)) v = c.path;
      else if (/motorway/.test(id)) v = c.motorway;
      else if (/trunk_primary/.test(id)) v = c.major;
      else if (/secondary_tertiary|_link$/.test(id)) v = c.secondary;
      else if (/minor|street|service_track/.test(id)) v = c.minor;
      return v ? { "line-color": v } : null;
    }
    return null;
  }
  // Place and street names in the chosen language: the Russian or Uzbek name from OpenStreetMap
  // when the map has one, otherwise the local name. Road numbers stay as they are.
  function labelLanguage() {
    var code = A.lang();
    if (!map || code === "en") return;
    var field = code === "ru"
      ? ["coalesce", ["get", "name:ru"], ["get", "name"], ["get", "name:latin"]]
      : ["coalesce", ["get", "name:uz"], ["get", "name:latin"], ["get", "name"]];
    map.getStyle().layers.forEach(function (l) {
      if (l.type !== "symbol" || !l.layout || !l.layout["text-field"]) return;
      if (JSON.stringify(l.layout["text-field"]).indexOf("name") === -1) return;
      try { map.setLayoutProperty(l.id, "text-field", field); } catch (err) { /* a layer the style changed: skip it */ }
    });
  }
  function paintMap() {
    if (!map || !styleReady) return;
    var c = PALETTE[isDark() ? "dark" : "light"];
    map.getStyle().layers.forEach(function (l) {
      var p = paintFor(l, c);
      if (!p) return;
      Object.keys(p).forEach(function (k) {
        try { map.setPaintProperty(l.id, k, p[k]); } catch (err) { /* a layer the style changed: skip it */ }
      });
    });
  }
  function pinHTML(st, on) {
    var s = A.status(st, car);
    if (s.kind === "none") return '<span class="mpin-dot" title="' + A.esc(st.name) + '"></span>';   // doesn't fit: small grey dot
    return '<span class="mpin-pill">' + (on ? A.icon.bolt("currentColor", 12) : '<span class="d"></span>') +
      A.maxKw(st) + " kW</span><span class=\"mpin-tail\"></span>";
  }
  function renderPins() {
    if (!map) return;
    S.forEach(function (st) {
      var on = st.id === selected, kind = A.status(st, car).kind;
      var m = markers[st.id];
      if (!m) {
        var el = document.createElement("button");
        el.type = "button";
        el.addEventListener("click", function (e) { e.stopPropagation(); go("#station/" + st.id); });
        m = markers[st.id] = new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([st.lng, st.lat]).addTo(map);
      }
      var node = m.getElement();                        // keep MapLibre's own marker classes
      node.classList.remove("k-free", "k-busy", "k-off", "k-none", "sel");
      node.classList.add("mpin", "k-" + kind);
      if (on) node.classList.add("sel");
      node.setAttribute("aria-label", A.t(st.name) + ", " + A.t(A.status(st, car).label));
      node.innerHTML = pinHTML(st, on);
      node.style.zIndex = on ? 3 : kind === "none" ? 1 : 2;
    });
  }
  function isDark() { return document.documentElement.getAttribute("data-theme") === "dark"; }
  function sheetPx() { return $("sheet").offsetHeight; }
  function initMap() {
    if (!window.maplibregl) { $("map-fallback").classList.remove("hidden"); return; }
    try {
      map = new maplibregl.Map({
        container: "map",
        style: MAP_STYLE,
        center: [here.lng, here.lat],
        zoom: 11.5,
        minZoom: 9,
        maxZoom: 18,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false
      });
    } catch (err) {                                     // no WebGL: the list still works
      map = null;
      $("map-fallback").classList.remove("hidden");
      return;
    }
    map.touchZoomRotate.disableRotation();
    map.on("style.load", function () { styleReady = true; paintMap(); labelLanguage(); });   // our colours and language before the first tiles show
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    map.once("load", function () {                      // map credits stay behind the small (i) button until tapped
      var attrib = map.getContainer().querySelector(".maplibregl-ctrl-attrib");
      if (attrib) attrib.classList.remove("maplibregl-compact-show");
    });
    var meEl = document.createElement("div");
    meEl.className = "me";
    meEl.innerHTML = "<i></i><i></i>";
    me = new maplibregl.Marker({ element: meEl }).setLngLat([here.lng, here.lat]).addTo(map);
    renderPins();
    var b = new maplibregl.LngLatBounds([here.lng, here.lat], [here.lng, here.lat]);
    S.forEach(function (st) { b.extend([st.lng, st.lat]); });
    map.fitBounds(b, { padding: { top: 150, bottom: sheetPx() + 30, left: 40, right: 40 }, duration: 0, maxZoom: 14 });
  }
  function setMapTheme() { paintMap(); }               // light/dark changed: repaint the same map
  // Moves the map so a station sits in the visible part above the station panel.
  function focusStation(st) {
    if (!map) return;
    map.flyTo({
      center: [st.lng, st.lat],
      zoom: Math.max(map.getZoom(), 13.5),
      offset: [0, -map.getContainer().clientHeight * 0.25],
      duration: 700
    });
  }

  /* ---------- Appearance: light, dark or follow the phone ---------- */
  var darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function applyTheme() {
    var pref = A.store.get("theme", "light");
    var dark = pref === "dark" || (pref === "auto" && darkQuery && darkQuery.matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#000000" : "#F5F5F7");
    document.querySelectorAll("#theme-switch [data-theme-opt]").forEach(function (b) {
      b.setAttribute("aria-checked", String(b.dataset.themeOpt === pref));
    });
    setMapTheme();
  }
  $("theme-switch").addEventListener("click", function (e) {
    var b = e.target.closest("[data-theme-opt]");
    if (!b) return;
    A.store.set("theme", b.dataset.themeOpt);
    applyTheme();
  });
  if (darkQuery) {
    var onSystemChange = function () { if (A.store.get("theme", "light") === "auto") applyTheme(); };
    if (darkQuery.addEventListener) darkQuery.addEventListener("change", onSystemChange);
    else if (darkQuery.addListener) darkQuery.addListener(onSystemChange);
  }

  /* ---------- Station sheet ---------- */
  function connRow(c) {
    var fits = car.conns.indexOf(c.type) !== -1;
    var pill = c.state === "free" ? '<span class="pill free">Free</span>' : c.state === "busy" ? '<span class="pill busy">In use</span>' : '<span class="pill off">Offline</span>';
    var sub, color = "var(--muted)";
    if (c.state === "off") sub = "Reported out of order";
    else if (c.state === "busy") sub = "Free in ~" + (c.eta || 30) + " min";
    else if (fits) { sub = "Fits your car"; color = "var(--green-text)"; }
    else sub = "Doesn't fit your car";
    return '<div class="conn"><span class="grow"><span class="t-title" style="font-size:14px">' + C[c.type].name + " · " + c.kw + " kW " + C[c.type].current + "</span>" +
      '<span style="font-size:12px;font-weight:500;color:' + color + '">' + sub + (c.bay ? " · Bay " + c.bay : "") + "</span></span>" + pill + "</div>";
  }
  function stationHTML(st) {
    var s = A.status(st, car), isFav = favs.indexOf(st.id) !== -1;
    var fresh = st.verifiedMin != null && st.verifiedMin <= 60 && st.lastReport !== "broken";
    var cta;
    if (s.cta === "charge") cta = '<a class="btn btn-dark lg block" href="#charging/' + st.id + '">' + A.icon.bolt("#3DD68C", 16) + "Start charging · " + C[s.best.type].name + "</a>";
    else if (s.cta === "queue") cta = '<a class="btn btn-dark lg block" href="../reserve.html?station=' + st.id + '&amp;mode=queue">Join the queue · ~' + s.eta + " min</a>";
    else if (s.cta === "offline") cta = '<button type="button" class="btn lg block" disabled>No working connectors</button>';
    else cta = '<a class="btn btn-soft lg block" href="../add-car.html">No connector fits your car</a>';

    return '<div class="grab"></div>' +
      '<div class="st-head"><span class="grow"><h2 class="panel-title" id="st-title">' + A.esc(st.name) + '</h2><span class="t-sub">' + A.esc(st.address) + "</span></span>" +
        '<button type="button" class="icon-btn" data-act="fav" aria-pressed="' + isFav + '" aria-label="' + (isFav ? "Remove from favorites" : "Save to favorites") + '">' + heart(isFav) + "</button>" +
        '<a class="icon-btn" href="#map" aria-label="Close">' + ICON.close + "</a></div>" +
      '<div class="checked">' + checkIcon(fresh) + A.checkedText(st) + " · " + A.esc(st.hours) + "</div>" +
      (s.warn ? '<div class="warn-box">Drivers reported this station as broken ' + A.timeAgo(st.verifiedMin) + ". Check before you drive there.</div>" : "") +
      '<div class="info-row"><div><span class="eyebrow">Distance</span><strong>' + A.km(dist(st)) + ' km</strong></div><div><span class="eyebrow">Max power</span><strong>' + A.maxKw(st) + ' kW</strong></div><div><span class="eyebrow">Per kWh</span><strong>' + A.priceLabel() + "</strong></div></div>" +
      '<div><h3 class="sec">Connectors</h3>' + st.connectors.map(connRow).join("") + "</div>" +
      (st.amenities.length ? '<div class="tags">' + st.amenities.map(function (a) { return '<span class="tag">' + A.esc(a) + "</span>"; }).join("") + "</div>" : "") +
      (sent[st.id]
        ? '<div class="report done">Thanks! Other drivers now see your report.</div>'
        : '<div class="report"><span class="t-sub">Is this station working right now?</span><div class="row">' +
          '<button type="button" class="m-chip" data-act="report" data-status="ok">Works</button>' +
          '<button type="button" class="m-chip" data-act="report" data-status="busy">Busy</button>' +
          '<button type="button" class="m-chip" data-act="report" data-status="broken">Broken</button></div></div>') +
      '<div class="panel-actions"><div class="row">' +
        '<a class="btn btn-soft" href="../route.html?station=' + st.id + '">' + ICON.nav + "Navigate</a>" +
        (s.cta === "charge" ? '<a class="btn btn-soft" href="../reserve.html?station=' + st.id + '">' + ICON.clock + "Reserve</a>" : "") +
      "</div>" + cta + "</div>";
  }
  function openStation(id, fly) {
    var st = findStation(id);
    if (!st) { go("#map"); A.toast("That station isn't on the map"); return; }
    var changed = selected !== id;
    selected = id;
    A.store.set("lastStation", id);
    var panel = $("station-panel");
    var top = panel.scrollTop;
    panel.innerHTML = stationHTML(st);
    if (!changed) panel.scrollTop = top;
    $("station-overlay").classList.remove("hidden");
    renderPins();
    if (fly && changed) focusStation(st);
  }

  $("station-panel").addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (!b || !selected) return;
    var id = selected;
    if (b.dataset.act === "fav") {
      var i = favs.indexOf(id);
      if (i === -1) { favs.push(id); A.toast("Saved to favorites"); } else { favs.splice(i, 1); A.toast("Removed from favorites"); }
      A.store.set("favs", favs);
      openStation(id, false);
    } else if (b.dataset.act === "report") {
      var buttons = $("station-panel").querySelectorAll('[data-act="report"]');
      buttons.forEach(function (x) { x.disabled = true; });
      A.report(id, b.dataset.status).then(function (ok) {
        if (ok) { sent[id] = true; renderList(); openStation(id, false); }
        else buttons.forEach(function (x) { x.disabled = false; });
      });
    }
  });

  /* ---------- Start with a station code ---------- */
  function openScan() {
    $("code-chips").innerHTML = S.filter(function (st) { return A.status(st, car).cta === "charge"; }).slice(0, 6).map(function (st) {
      return '<button type="button" data-code="' + st.id + '">' + st.id + " · " + A.esc(st.short) + "</button>";
    }).join("");
    $("scan-overlay").classList.remove("hidden");
    setTimeout(function () { $("code").focus(); }, 350);
  }
  $("code-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-code]");
    if (b) $("code").value = b.dataset.code;
  });
  $("scan-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var code = $("code").value.trim().toLowerCase();
    if (!code) { A.toast("Enter the code printed on the charger"); return; }
    var st = findStation(code) || S.filter(function (x) { return x.name.toLowerCase().indexOf(code) !== -1; })[0];
    if (!st) { A.toast("No station with that code"); return; }
    $("code").value = "";
    go("#charging/" + st.id);
  });

  /* ---------- QR scanner: the camera button next to the station code (js/qr-scan.js) ----------
     The QR on a charger holds a link like https://…/mobile/#charging/city (stickers.html prints them),
     so the phone's own camera app opens the same thing. Plain codes ("city") work too. */
  var camera = null;
  function stationFromQr(text) {
    var t = String(text || "").trim();
    var m = t.match(/#charging\/([\w-]+)/) || t.match(/[?&]station=([\w-]+)/) || t.match(/^(?:volt:)?([\w-]+)$/i);
    return m ? findStation(m[1].toLowerCase()) : null;
  }
  function closeCamera() {
    if (!camera) return;
    var c = camera;
    camera = null;
    c.close();
  }
  $("cam-open").addEventListener("click", function () {
    if (!window.QrScan) { A.toast("Couldn't open the camera. Enter the code instead."); return; }
    closeCamera();
    camera = QrScan.open($("app"), {
      match: stationFromQr,
      onFound: function (st) { $("code").value = ""; go("#charging/" + st.id); },
      onManual: function () { setTimeout(function () { $("code").focus(); }, 50); },
      onClose: function () { camera = null; }
    });
  });

  /* ---------- Live charging (demo session, saved on this phone) ---------- */
  function startSession(id) {
    var st = findStation(id);
    if (!st) return false;
    var s = A.status(st, car);
    if (s.cta !== "charge") {
      A.toast(s.cta === "queue" ? "No free connector that fits your car right now" : "This station can't charge your car right now");
      go("#station/" + id);
      return false;
    }
    var active = A.activeSession();                 // a session already running here just continues
    if (!active || active.stationId !== id) A.newSession(st, s.best);
    A.store.set("lastStation", id);
    history.replaceState(null, "", "#charging");
    return true;
  }
  var doneScreen = null;                            // "Charging complete" (js/charge-done.js)
  function stopTimer() {
    if (chargeTimer) { clearInterval(chargeTimer); chargeTimer = null; }
    if (doneScreen) { doneScreen.close(); doneScreen = null; }
  }
  function finishSession() {
    var active = A.activeSession();
    if (!active) return;
    A.endSession(active);
    stopTimer();
    location.href = "../receipt.html?done=1";
  }
  // Demo session: the battery fills to 100% like a time-lapse (APP.chargeState), then the bay is free for 10 minutes.
  function renderCharging(countUp) {
    var active = A.activeSession();
    var st = active && findStation(active.stationId);
    $("ch-empty").classList.toggle("hidden", !!st);
    $("ch-live").classList.toggle("hidden", !st);
    stopTimer();
    if (!st) return;

    $("ch-station").textContent = st.name;
    $("ch-live-label").textContent = "Live · " + C[active.connType].name + (active.bay ? " · Bay " + active.bay : "");
    $("ch-car").textContent = car.brand + " " + car.model + " · " + C[active.connType].name + " " + active.kw + " kW";
    $("ch-notify").checked = A.store.get("notify80", true);

    function set(id, text) { var el = $(id); if (el.textContent !== String(text)) el.textContent = text; }
    var shown = countUp ? 0 : A.chargeState(active).pct;
    function tick() {
      var c = A.chargeState(active);
      shown = shown < c.pct ? Math.min(c.pct, shown + 2) : c.pct;
      set("ch-pct", shown);
      $("ch-ring").setAttribute("stroke-dasharray", (RING * shown / 100).toFixed(1) + " 767");
      set("ch-ring-title", "Battery at " + shown + " percent");
      set("ch-sub", c.stopped ? "Stopped at " + c.pct + "%" : c.done ? "Charged to 100%" : "100% in " + c.minsLeft + " min");
      $("ch-sub").style.color = c.done ? "var(--green-text)" : "";
      set("ch-energy", A.dec(c.kwh, 1));
      set("ch-power", c.power);
      set("ch-time", Math.floor(c.secs / 60) + ":" + String(c.secs % 60).padStart(2, "0"));
      set("ch-cost", A.costLabel(c.kwh));
      var notify = A.store.get("notify80", true);
      set("ch-notify-sub", notify ? (c.pct >= 80 ? "Telegram message sent" : "Telegram message") : "Off");
      $("ch-live").classList.toggle("is-filling", !c.done);
      if (c.pct >= 80 && notify && !active.told.n80) {
        active.told.n80 = true;
        A.store.set("activeSession", active);
        A.toast("Battery reached 80%. Telegram message sent (example)");
      }
      if (c.done && shown >= c.pct && !doneScreen) {
        doneScreen = ChargeDone.open($("app"), active, { onMoved: finishSession });
      }
    }
    tick();
    chargeTimer = setInterval(tick, 100);
  }
  $("ch-notify").addEventListener("change", function () {
    A.store.set("notify80", this.checked);
  });
  // Ending early stops the charger; the car still has to leave the bay (free minutes, then the idle fee).
  $("ch-end").addEventListener("click", function () {
    var active = A.activeSession();
    if (!active) return;
    A.stopSession(active);
    renderCharging(false);
  });

  /* ---------- Rewards and coupons (js/rewards.js) ---------- */
  var R = window.Rewards;
  function chargesText(n) { return n === 1 ? "You have 1 charge" : "You have " + n + " charges"; }
  function renderRewards() {
    var n = R.charges();
    $("rw-count").textContent = chargesText(n);
    $("rw-offers").innerHTML = R.partners.map(function (p) {
      var dots = "", left = p.cost - n;
      for (var i = 0; i < p.cost; i++) dots += '<i class="' + (i < n ? "on" : "") + '"></i>';
      return '<div class="rw-offer tone-' + p.tone + '">' +
        '<span class="rw-emoji" aria-hidden="true">' + p.emoji + "</span>" +
        '<strong class="rw-name">' + A.esc(p.reward) + "</strong>" +
        '<span class="t-sub" translate="no">' + A.esc(p.venue) + "</span>" +
        '<span class="rw-dots" aria-hidden="true">' + dots + "</span>" +
        (left <= 0
          ? '<button type="button" class="btn btn-dark sm" data-take="' + p.id + '">Get for ' + p.cost + " charges</button>"
          : '<button type="button" class="btn sm" disabled>' + (left === 1 ? "1 more charge" : left + " more charges") + "</button>") +
        "</div>";
    }).join("");
    var list = R.coupons();
    $("rw-coupons-label").classList.toggle("hidden", !list.length);
    $("rw-coupons").classList.toggle("hidden", !list.length);
    $("rw-coupons").innerHTML = list.slice(0, 6).map(function (c) {
      var info = R.inspect(c.code), p = R.partner(c.partner);
      if (!info.ok || !p) return "";
      var pill = info.used ? '<span class="pill off">Used</span>' : info.expired ? '<span class="pill off">Expired</span>' : '<span class="pill free">Active</span>';
      var sub = info.used ? "Used · " + A.when(info.used.at) : info.expired ? "Expired" : "Valid until " + info.validUntil;
      return '<a class="item" href="#coupon/' + c.code + '"><span class="tile sm rw-tile tone-' + p.tone + '" aria-hidden="true">' + p.emoji + "</span>" +
        '<span class="grow"><span class="t-title"><span>' + A.esc(p.reward) + '</span> · <span translate="no">' + A.esc(p.venue) + "</span></span>" +
        '<span class="t-sub">' + sub + "</span></span>" + pill + "</a>";
    }).join("");
  }
  $("rw-offers").addEventListener("click", function (e) {
    var b = e.target.closest("[data-take]");
    if (!b) return;
    var code = R.take(Number(b.dataset.take));
    if (!code) return;
    A.toast("Coupon ready");
    go("#coupon/" + code);
  });
  $("rw-demo").addEventListener("click", function () {
    R.addDemoCharge();
    renderRewards();
    A.toast("+1 charge (demo)");
  });
  // The coupon to show at the till: QR code (opens the cashier page) and the same code as 9 digits.
  function openCoupon(code) {
    var info = R.inspect(code);
    var mine = R.coupons().some(function (c) { return c.code === code; });
    if (!info.ok || !mine) { go("#wallet"); return; }
    var p = info.partner, off = info.used || info.expired;
    $("coupon-panel").innerHTML =
      '<div class="grab"></div>' +
      '<div class="cp-head"><span class="rw-emoji tile rw-tile tone-' + p.tone + '" aria-hidden="true">' + p.emoji + "</span>" +
        '<span class="grow"><h2 class="panel-title" id="cp-title">' + A.esc(p.reward) + '</h2><span class="t-sub" translate="no">' + A.esc(p.venue) + "</span></span></div>" +
      '<div class="cp-qr' + (off ? " is-off" : "") + '">' + A.qrSvg(R.link(code)) +
        (info.used ? '<span class="cp-stamp"><span>Used</span></span>' : info.expired ? '<span class="cp-stamp grey"><span>Expired</span></span>' : "") + "</div>" +
      '<div class="cp-code" translate="no">' + R.pretty(code) + "</div>" +
      '<p class="t-sub cp-note">' + (info.used ? "Used · " + A.when(info.used.at)
        : info.expired ? "Expired" : "Show this at the cashier. They scan the QR code or type the digits.") + "</p>" +
      (off ? "" : '<p class="cp-until">Valid until ' + info.validUntil + "</p>") +
      '<div class="panel-actions">' +
        (off ? "" : '<a class="btn btn-soft block" href="cashier.html#c=' + code + '" target="_blank" rel="noopener">Open the cashier page (demo)</a>') +
        '<a class="btn btn-dark lg block" href="#wallet">Done</a>' +
      "</div>";
    $("coupon-overlay").classList.remove("hidden");
  }
  // The cashier page in another tab of this browser marked a coupon used: show it straight away.
  window.addEventListener("storage", function (e) {
    if (e.key !== "evweb:usedCoupons" && e.key !== "evweb:rewardEarned") return;
    if ($("view-wallet").classList.contains("hidden")) return;
    renderRewards();
    var m = location.hash.match(/^#coupon\/(\d{9})/);
    if (m && !$("coupon-overlay").classList.contains("hidden")) {
      var was = $("coupon-panel").querySelector(".cp-stamp");
      openCoupon(m[1]);
      var info = R.inspect(m[1]);
      if (info.used && !was) A.toast("Coupon used · " + info.partner.venue);
    }
  });

  /* ---------- Wallet ---------- */
  function renderWallet() {
    renderRewards();
    $("w-balance").textContent = A.fmt(A.balance());
    var list = A.activity();
    if (!list.length) {
      $("w-activity").innerHTML = '<div class="empty"><strong>No activity yet</strong><span class="t-sub">Top-ups and charging sessions show up here.</span>' +
        '<a class="btn btn-dark sm" href="../topup.html">Top up</a></div>';
      return;
    }
    $("w-activity").innerHTML = list.slice(0, 10).map(function (e, i) {
      if (e.type === "topup") {
        return '<a class="item" href="../topup.html"><span class="tile sm grey"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span>' +
          '<span class="grow"><span class="t-title">Top-up · ' + A.esc(e.method) + '</span><span class="t-sub">' + A.when(e.at) + "</span></span>" +
          '<span class="t-title green">+' + A.fmt(e.amount) + "</span></a>";
      }
      var st = findStation(e.stationId);
      return '<a class="item" href="../receipt.html?i=' + i + '"><span class="tile sm green">' + A.icon.bolt("#15A05A", 16) + "</span>" +
        '<span class="grow"><span class="t-title">' + A.esc(st ? st.name : "Charging") + '</span><span class="t-sub">' + A.when(e.at) + " · " + e.kwh.toFixed(1) + " kWh</span></span>" +
        '<span class="t-title">−' + A.sessionCostLabel(e) + "</span></a>";
    }).join("");
  }

  /* ---------- Profile ---------- */
  function renderProfile() {
    var reports = A.store.get("reports", 0);
    $("p-reports").textContent = Math.min(reports, 10) + " of 10 checks";
    $("p-bar").style.width = "0";
    setTimeout(function () { $("p-bar").style.width = Math.min(reports / 10, 1) * 100 + "%"; }, 80);
    $("p-car").textContent = car.brand + " " + car.model;
    $("p-conns").textContent = car.conns.map(function (t) { return C[t].name; }).join(" · ");
    $("p-favs").textContent = favs.length;
    var alerts = A.store.get("alerts", { n80: true, resv: true, fav: true, low: true, news: false });
    $("p-alerts").textContent = Object.keys(alerts).filter(function (k) { return alerts[k]; }).length + " on";
    var lang = A.lang();
    document.querySelectorAll("#view-profile [data-lang]").forEach(function (b) {
      b.setAttribute("aria-checked", String(b.dataset.lang === lang));
    });
  }

  /* ---------- Router ---------- */
  function route() {
    var parts = (location.hash.replace(/^#\/?/, "") || "map").split("/");
    var name = parts[0], arg = parts[1];
    closeSheets();
    if (name !== "charging") stopTimer();

    if (name === "station" && arg) {
      showView("map");
      openStation(arg, true);
    } else if (name === "scan") {
      showView("map");
      openScan();
    } else if (name === "charging") {
      var fresh = false;
      if (arg) { if (!startSession(arg)) return; fresh = true; }
      showView("charging");
      renderCharging(fresh);
    } else if (name === "wallet" || name === "rewards" || name === "coupon") {
      showView("wallet");
      renderWallet();
      if (name === "rewards") $("rewards").scrollIntoView({ block: "start" });
      if (name === "coupon" && arg) openCoupon(arg);
    } else if (name === "profile") {
      showView("profile");
      renderProfile();
    } else {
      showView("map");
      if (selected) { selected = null; renderPins(); }
    }
  }
  window.addEventListener("hashchange", route);

  /* ---------- Nearby sheet: drag between three heights ----------
     peek = just the title, half = the default, full = up to the filter chips. Drag the top of the
     sheet (handle + title) and it follows the finger; let go and it settles on the nearest height,
     carried further by a flick. Tapping the top steps it up (or back to half from full).
     The station list scrolls on its own. Only two list gestures move the sheet, because scrolling
     can't use them: pulling down when the list is already at the top, and pushing up when the
     whole list already fits. */
  var viewMap = $("view-map"), sheetEl = $("sheet"), sheetList = $("list"), grab = $("sheet-grab");
  var snapName = "half", sheetH = 0, snaps = null, sheetDrag = null, skipGrabClick = false;
  function measureSnaps() {
    var v = viewMap.getBoundingClientRect();
    if (!v.height) return null;                          // map screen is hidden
    var bar = document.querySelector(".tabbar").getBoundingClientRect();
    var top = viewMap.querySelector(".m-top").getBoundingClientRect();
    var peek = Math.round(grab.offsetHeight + (v.bottom - bar.top) + 6);
    var full = Math.round(v.height - (top.bottom - v.top) - 8);
    var half = Math.round(Math.min(Math.max(v.height * 0.46, peek + 140), full - 80));
    return { peek: peek, half: half, full: full };
  }
  function setSheetH(h) {
    sheetH = h;
    viewMap.style.setProperty("--sheet-h", h + "px");
    if (!snaps) return;
    viewMap.classList.toggle("sheet-low", h < snaps.peek + 30);    // list hidden: only the title shows
    viewMap.classList.toggle("sheet-high", h > snaps.half + 50);   // locate button makes way
  }
  function snapTo(name, instant) {
    snaps = measureSnaps();
    if (!snaps) return;
    snapName = name;
    if (instant) viewMap.classList.add("dragging");      // no slide, e.g. after a resize
    setSheetH(snaps[name]);
    if (instant) { void sheetEl.offsetHeight; viewMap.classList.remove("dragging"); }
    var t = $("sheet-toggle");
    t.setAttribute("aria-expanded", String(name === "full"));
    t.setAttribute("aria-label", name === "full" ? "Show fewer stations" : "Show more stations");
  }
  function rubber(d) { return d / (1 + d / 70); }       // past either end the sheet gives less and less
  function sheetStart(y) {
    snaps = measureSnaps();
    if (!snaps) return false;
    sheetDrag = { y0: y, h0: sheetH, y: y, t: performance.now(), v: 0, moved: false };
    viewMap.classList.add("dragging");
    return true;
  }
  function sheetMove(y) {
    var d = sheetDrag, now = performance.now();
    if (now > d.t) d.v = 0.7 * ((d.y - y) / (now - d.t)) + 0.3 * d.v;   // px per ms, upward is positive
    d.y = y;
    d.t = now;
    if (Math.abs(y - d.y0) > 4) d.moved = true;
    var h = d.h0 + (d.y0 - y);
    if (h > snaps.full) h = snaps.full + rubber(h - snaps.full);
    if (h < snaps.peek) h = snaps.peek - rubber(snaps.peek - h);
    setSheetH(h);
  }
  function sheetEnd() {                                  // returns true if the sheet was really dragged
    var d = sheetDrag;
    sheetDrag = null;
    viewMap.classList.remove("dragging");
    var v = performance.now() - d.t > 90 ? 0 : d.v;      // finger stopped before letting go: no flick
    var aim = sheetH + v * 200;                          // where the flick would carry the sheet
    var best = "half";
    ["peek", "half", "full"].forEach(function (n) {
      if (Math.abs(snaps[n] - aim) < Math.abs(snaps[best] - aim)) best = n;
    });
    snapTo(best);
    return d.moved;
  }
  grab.addEventListener("pointerdown", function (e) {
    if (e.button !== 0 || !sheetStart(e.clientY)) return;
    sheetDrag.id = e.pointerId;
    try { grab.setPointerCapture(e.pointerId); } catch (err) { /* old browsers: still works while over the grab */ }
  });
  grab.addEventListener("pointermove", function (e) {
    if (sheetDrag && e.pointerId === sheetDrag.id) sheetMove(e.clientY);
  });
  function grabEnd(e) {
    if (!sheetDrag || e.pointerId !== sheetDrag.id) return;
    if (sheetEnd()) {                                    // a drag is not also a tap
      skipGrabClick = true;
      setTimeout(function () { skipGrabClick = false; }, 350);
    }
  }
  grab.addEventListener("pointerup", grabEnd);
  grab.addEventListener("pointercancel", grabEnd);
  grab.addEventListener("click", function () {
    if (skipGrabClick) return;
    snapTo(snapName === "peek" ? "half" : snapName === "half" ? "full" : "half");
  });
  // List gestures (touch only; a mouse scrolls the list with the wheel).
  var listTouch = null, skipListClick = false;
  sheetList.addEventListener("touchstart", function (e) {
    listTouch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, mode: null } : null;
  }, { passive: true });
  sheetList.addEventListener("touchmove", function (e) {
    if (!listTouch) return;
    var t = e.touches[0], dy = t.clientY - listTouch.y;
    if (!listTouch.mode) {
      if (Math.abs(dy) < 3 || Math.abs(t.clientX - listTouch.x) > Math.abs(dy)) return;
      var atTop = sheetList.scrollTop <= 0;
      var fits = sheetList.scrollHeight <= sheetList.clientHeight + 1;
      var takeOver = (dy > 0 && atTop) || (dy < 0 && fits && snapName !== "full");
      listTouch.mode = takeOver && sheetStart(listTouch.y) ? "sheet" : "scroll";
    }
    if (listTouch.mode === "sheet") {
      if (e.cancelable) e.preventDefault();
      sheetMove(t.clientY);
    }
  }, { passive: false });
  function listTouchEnd() {
    if (listTouch && listTouch.mode === "sheet" && sheetDrag) {
      skipListClick = sheetEnd();
      setTimeout(function () { skipListClick = false; }, 350);
    }
    listTouch = null;
  }
  sheetList.addEventListener("touchend", listTouchEnd);
  sheetList.addEventListener("touchcancel", listTouchEnd);
  sheetList.addEventListener("click", function (e) {    // letting go after moving the sheet must not open a station
    if (skipListClick) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  sheetList.addEventListener("scroll", function () {     // hairline under the title once rows pass under it
    sheetEl.classList.toggle("scrolled", sheetList.scrollTop > 2);
  }, { passive: true });
  window.addEventListener("resize", function () { snapTo(snapName, true); });

  /* ---------- Map screen controls ---------- */
  $("list").addEventListener("click", function (e) {
    if (!e.target.closest("[data-clear]")) return;
    filters.avail = filters.fast = false;
    filters.q = "";
    $("q").value = "";
    $("f-avail").setAttribute("aria-pressed", "false");
    $("f-fast").setAttribute("aria-pressed", "false");
    renderList();
  });
  ["avail", "fast"].forEach(function (key) {
    $("f-" + key).addEventListener("click", function () {
      filters[key] = !filters[key];
      this.setAttribute("aria-pressed", String(filters[key]));
      renderList();
    });
  });
  $("q").addEventListener("input", function () {
    filters.q = this.value.trim().toLowerCase();
    renderList();
  });
  $("q").addEventListener("focus", function () {
    snapTo("full");
  });
  $("locate").addEventListener("click", function () {
    function useDefault() {
      if (map) map.flyTo({ center: [here.lng, here.lat], zoom: 13, duration: 800 });
      A.toast("Location is off, so distances are from " + here.label);
    }
    if (!navigator.geolocation) { useDefault(); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      here = { lat: p.coords.latitude, lng: p.coords.longitude, label: "your location" };
      A.store.set("here", here);
      if (me) me.setLngLat([here.lng, here.lat]);
      if (map) map.flyTo({ center: [here.lng, here.lat], zoom: 13, duration: 800 });
      renderList();
      A.toast("Showing chargers near you");
    }, useDefault, { timeout: 8000, maximumAge: 60000 });
  });

  /* ---------- Start ---------- */
  $("car-label").textContent = A.carLabel(car);
  applyTheme();
  renderList();
  snapTo("half", true);                                  // before the map, so it fits the stations above the sheet
  initMap();
  route();

  // Every 30 seconds, pull other drivers' reports from the server.
  if (A.online) {
    setInterval(function () {
      A.refreshStations().then(function (ok) {
        if (!ok) return;
        renderList();
        renderPins();
        if (selected && !$("station-overlay").classList.contains("hidden")) openStation(selected, false);
      });
    }, 30000);
  }
})();
