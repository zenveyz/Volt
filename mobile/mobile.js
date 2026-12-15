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
  var VIEWS = ["map", "charging", "wallet", "cards", "profile"];
  var TAB_OF = { cards: "wallet" };                     // screens inside a tab keep that tab lit
  var currentView = null;
  function showView(name) {
    VIEWS.forEach(function (v) { $("view-" + v).classList.toggle("hidden", v !== name); });
    var tab = TAB_OF[name] || name;
    document.querySelectorAll(".tabbar [data-tab]").forEach(function (a) {
      if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    currentView = tab;
    moveBubble(tab);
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
  var OVERLAYS = ["station-overlay", "coupon-overlay", "pay-overlay", "account-overlay", "scan-overlay"];
  function closeSheets() {
    OVERLAYS.forEach(function (id) { $(id).classList.add("hidden"); });
    closeCamera();
  }

  /* ---------- Swipe a bottom panel down to close it ----------
     Works on every panel (station, coupon, payments, account, station code). Pull down from anywhere
     while the panel is scrolled to the top, or from the grab bar at any time. The panel follows the
     finger; let go far enough (or flick) and it slides away, otherwise it springs back.
     Closing goes to the backdrop's address, the same as tapping outside the panel. */
  OVERLAYS.forEach(function (id) {
    var overlay = $(id), panel = overlay.querySelector(".panel"), back = overlay.querySelector(".backdrop");
    var d = null;
    function clear() {
      panel.style.transform = panel.style.transition = "";
      back.style.opacity = back.style.transition = "";
    }
    function start(y, onGrab) {
      if (!onGrab && panel.scrollTop > 0) return;        // the panel's own content scrolls first
      d = { y0: y, y: y, t: performance.now(), v: 0, on: false, onGrab: onGrab };
    }
    function move(y, e) {
      if (!d) return;
      var dy = y - d.y0, now = performance.now();
      if (!d.on) {
        if (dy < 0 && !d.onGrab) { d = null; return; }   // pushing up: let the panel scroll
        if (dy < 6) return;
        d.on = true;
        panel.style.transition = "none";
      }
      if (e.cancelable) e.preventDefault();
      if (now > d.t) d.v = 0.7 * ((y - d.y) / (now - d.t)) + 0.3 * d.v;   // px per ms, downward is positive
      d.y = y;
      d.t = now;
      var pull = Math.max(0, dy);
      panel.style.transform = "translateY(" + pull + "px)";
      back.style.opacity = String(Math.max(0.15, 1 - pull / Math.max(1, panel.offsetHeight)));
    }
    function end() {
      if (!d) return;
      var g = d;
      d = null;
      if (!g.on) return;
      var pull = g.y - g.y0, fresh = performance.now() - g.t < 90;
      if (pull > Math.min(130, panel.offsetHeight * 0.3) || (fresh && g.v > 0.5)) {
        panel.style.transition = "transform .24s cubic-bezier(.4, 0, 1, 1)";
        panel.style.transform = "translateY(100%)";
        back.style.transition = "opacity .24s ease";
        back.style.opacity = "0";
        setTimeout(function () { go(back.getAttribute("href")); setTimeout(clear, 30); }, 220);
      } else {
        panel.style.transition = "transform .35s var(--ease)";
        panel.style.transform = "";
        back.style.opacity = "";
        setTimeout(clear, 360);
      }
    }
    panel.addEventListener("touchstart", function (e) {
      if (e.touches.length === 1) start(e.touches[0].clientY, !!e.target.closest(".grab"));
    }, { passive: true });
    panel.addEventListener("touchmove", function (e) { if (d) move(e.touches[0].clientY, e); }, { passive: false });
    panel.addEventListener("touchend", end);
    panel.addEventListener("touchcancel", end);
    // With a mouse, drag the grab bar.
    panel.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0 || !e.target.closest(".grab")) return;
      start(e.clientY, true);
      var onMove = function (ev) { move(ev.clientY, ev); };
      var onUp = function () { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); end(); };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  });

  /* ---------- Nearby: station cards over the map ----------
     Like Uber or Google Maps: the map fills the screen and the nearby stations are cards you swipe
     sideways at the bottom, nearest first. The card in front is "focused": its pin turns black and the
     map glides to it. Tapping a pin brings its card to the front; tapping a card opens the station. */
  var focused = null;                                   // station whose card is in front
  function availText(s) {
    return s.kind === "free" ? s.free.length + " of " + s.fit.length + " free" : s.kind === "busy" ? "~" + s.eta + " min wait" : "Offline";
  }
  function routeUrl(st) { return "https://yandex.uz/maps/?rtext=~" + st.lat + "%2C" + st.lng + "&amp;rtt=auto"; }
  function renderList() {
    var items = visible();
    var freeNow = items.filter(function (st) { return A.status(st, car).kind === "free"; }).length;
    $("count").innerHTML = '<span class="free-dot"></span><b>' + freeNow + " free now</b> · " + items.length + (items.length === 1 ? " fits" : " fit") + " your car";
    if (!items.length) {
      focused = null;
      $("list").innerHTML = '<div class="st-card empty-card"><strong>No stations match</strong><span class="t-sub">Try another search or clear the filters.</span>' +
        '<button type="button" class="btn btn-dark sm" data-clear>Clear filters</button></div>';
      renderPins();
      return;
    }
    $("list").innerHTML = items.map(function (st) {
      var s = A.status(st, car);
      var main = s.cta === "charge"
        ? '<a class="btn btn-dark sm" href="#charging/' + st.id + '">' + A.icon.bolt("currentColor", 14) + "Start</a>"
        : '<a class="btn btn-dark sm" href="#station/' + st.id + '">Details</a>';
      return '<div class="st-card" role="listitem" data-id="' + st.id + '">' +
        '<a class="st-card-main" href="#station/' + st.id + '">' +
          '<span class="st-top"><span class="st-name">' + A.esc(st.name) + '</span><span class="st-kw2">' + A.maxKw(st) + " kW</span></span>" +
          '<span class="st-meta"><span>' + A.km(dist(st)) + " km</span> · <span>" + types(st) + "</span></span>" +
          '<span class="st-avail k-' + s.kind + '"><i></i>' + availText(s) + "</span>" +
          (s.warn ? '<span class="st-warn">Drivers report a problem</span>' : "") +
        "</a>" +
        '<div class="st-card-actions">' + main + '<a class="btn btn-soft sm" href="' + routeUrl(st) + '" target="_blank" rel="noopener">' + ICON.nav + "Navigate</a></div>" +
      "</div>";
    }).join("");
    if (!focused || !items.some(function (st) { return st.id === focused; })) focused = items[0].id;
    showCard(focused, false);
    renderPins();
  }
  // Brings a station's card to the front of the row (without moving the map).
  function showCard(id, smooth) {
    var card = $("list").querySelector('[data-id="' + id + '"]');
    if (!card) return false;
    var row = $("list");
    cardsScrolling = true;
    row.scrollTo({ left: card.offsetLeft - 14, behavior: smooth ? "smooth" : "auto" });
    clearTimeout(cardsTimer);
    cardsTimer = setTimeout(function () { cardsScrolling = false; }, smooth ? 500 : 50);
    return true;
  }
  var cardsTimer = null, cardsScrolling = false;
  // After a swipe settles, the card in front becomes the focused one and the map glides to it.
  $("list").addEventListener("scroll", function () {
    clearTimeout(cardsTimer);
    cardsTimer = setTimeout(function () {
      if (cardsScrolling) { cardsScrolling = false; return; }
      var row = $("list"), best = null, bestD = Infinity;
      row.querySelectorAll("[data-id]").forEach(function (c) {
        var d = Math.abs(c.offsetLeft - 14 - row.scrollLeft);
        if (d < bestD) { bestD = d; best = c; }
      });
      if (!best || best.dataset.id === focused) return;
      focused = best.dataset.id;
      renderPins();
      var st = findStation(focused);
      if (map && st) map.easeTo({ center: [st.lng, st.lat], offset: [0, -nearbyPx() / 2], duration: 600 });
    }, 140);
  }, { passive: true });
  // Pins: a station that's in the row brings its card forward; one that isn't (doesn't fit the car) opens.
  function pinTapped(id) {
    if (showCard(id, true)) { focused = id; renderPins(); return; }
    go("#station/" + id);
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
      var on = st.id === (selected || focused), kind = A.status(st, car).kind;
      var m = markers[st.id];
      if (!m) {
        var el = document.createElement("button");
        el.type = "button";
        el.addEventListener("click", function (e) { e.stopPropagation(); pinTapped(st.id); });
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
  // How much of the map the station cards (and the tab bar under them) cover.
  function nearbyPx() {
    var v = $("view-map").getBoundingClientRect(), n = $("nearby").getBoundingClientRect();
    return v.height && n.height ? Math.max(0, v.bottom - n.top) : 260;
  }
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
    map.fitBounds(b, { padding: { top: 150, bottom: nearbyPx() + 30, left: 40, right: 40 }, duration: 0, maxZoom: 14 });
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
  // Station panel, laid out like a place card in Apple Maps: name, three round actions, the main
  // button, then tabs. Overview = the key numbers; Connectors = each plug and whether it's free;
  // Reviews = when drivers last checked it, and "is it working?" for you to answer.
  var stTab = "overview";
  function fact(label, value) { return '<div class="fact"><span class="t-sub">' + label + "</span><strong>" + value + "</strong></div>"; }
  function stationHTML(st) {
    var s = A.status(st, car), isFav = favs.indexOf(st.id) !== -1;
    var fresh = st.verifiedMin != null && st.verifiedMin <= 60 && st.lastReport !== "broken";
    var cta;
    if (s.cta === "charge") cta = '<a class="btn btn-dark lg block" href="#charging/' + st.id + '">' + A.icon.bolt("currentColor", 16) + "Start charging · " + C[s.best.type].name + "</a>";
    else if (s.cta === "queue") cta = '<a class="btn btn-dark lg block" href="../reserve.html?station=' + st.id + '&amp;mode=queue">Join the queue · ~' + s.eta + " min</a>";
    else if (s.cta === "offline") cta = '<button type="button" class="btn lg block" disabled>No working connectors</button>';
    else cta = '<a class="btn btn-soft lg block" href="#car">No connector fits your car</a>';
    var avail = s.kind === "none" ? "Doesn't fit your car" : availText(s);
    var tabs = [["overview", "Overview"], ["conns", "Connectors"], ["reviews", "Reviews"]];
    var body;
    if (stTab === "conns") body = st.connectors.map(connRow).join("");
    else if (stTab === "reviews") {
      body = '<div class="checked">' + checkIcon(fresh) + A.checkedText(st) + "</div>" +
        (sent[st.id]
          ? '<div class="report done">Thanks! Other drivers now see your report.</div>'
          : '<div class="report"><span class="t-sub">Is this station working right now?</span><div class="row">' +
            '<button type="button" class="m-chip" data-act="report" data-status="ok">Works</button>' +
            '<button type="button" class="m-chip" data-act="report" data-status="busy">Busy</button>' +
            '<button type="button" class="m-chip" data-act="report" data-status="broken">Broken</button></div></div>');
    } else {
      body = '<div class="facts">' +
          fact("Max power", A.maxKw(st) + " kW") + fact("Price", A.priceLabel() + " so'm / kWh") +
          fact("Available", '<span class="st-avail k-' + s.kind + '"><i></i>' + avail + "</span>") + fact("Hours", A.esc(st.hours)) +
        "</div>" +
        (st.amenities.length ? '<div class="tags">' + st.amenities.map(function (a) { return '<span class="tag">' + A.esc(a) + "</span>"; }).join("") + "</div>" : "");
    }
    function act(inner, label, attrs) { return "<" + (attrs.indexOf("href") === -1 ? 'button type="button"' : "a") + ' class="st-act" ' + attrs + ">" + inner + "<span>" + label + "</span></" + (attrs.indexOf("href") === -1 ? "button" : "a") + ">"; }
    return '<div class="grab"></div>' +
      '<div class="st-head"><span class="grow"><h2 class="panel-title" id="st-title">' + A.esc(st.name) + '</h2>' +
        '<span class="t-sub"><span>' + A.esc(st.district) + "</span> · <span>" + A.km(dist(st)) + " km</span></span></span>" +
        '<a class="icon-btn" href="#map" aria-label="Close">' + ICON.close + "</a></div>" +
      (s.warn ? '<div class="warn-box">Drivers reported this station as broken ' + A.timeAgo(st.verifiedMin) + ". Check before you drive there.</div>" : "") +
      '<div class="st-acts">' +
        // Navigate opens the route in Yandex Maps (the app if the phone has it).
        act(ICON.nav, "Navigate", 'href="' + routeUrl(st) + '" target="_blank" rel="noopener"') +
        (s.cta === "charge" ? act(ICON.clock, "Reserve", 'href="../reserve.html?station=' + st.id + '"') : act(ICON.clock, "Queue", 'href="../reserve.html?station=' + st.id + '&amp;mode=queue"')) +
        act(heart(isFav), isFav ? "Saved" : "Save", 'data-act="fav" aria-pressed="' + isFav + '"') +
      "</div>" + cta +
      '<div class="st-tabs" role="tablist">' + tabs.map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (stTab === t[0]) + '" data-act="tab" data-tab-id="' + t[0] + '">' + t[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="st-body" role="tabpanel">' + body + "</div>";
  }
  function openStation(id, fly) {
    var st = findStation(id);
    if (!st) { go("#map"); A.toast("That station isn't on the map"); return; }
    var changed = selected !== id;
    if (changed) stTab = "overview";                   // a new station opens on Overview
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
    if (b.dataset.act === "tab") {
      stTab = b.dataset.tabId;
      openStation(id, false);
    } else if (b.dataset.act === "fav") {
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
    go("#receipt/done");                            // the receipt opens in the app (payment sheet below)
  }
  // The steps under the ring: what already happened (filled dot) and what comes next, with the
  // minutes as the demo counts them. Stopping early replaces the 80% and 100% steps.
  var lastSteps = "";
  function stepsHTML(active, c, notify) {
    function step(done, title, sub) {
      return '<li class="' + (done ? "done" : "") + '"><span class="step-dot" aria-hidden="true"></span><span class="grow"><span class="t-title">' + title + '</span><span class="t-sub">' + sub + "</span></span></li>";
    }
    function when(target) { var m = A.minsTo(active, target); return m ? "in " + m + " min" : "Done"; }
    var rows = step(true, "Started at " + c.from + "%", A.clock(active.startedAt));
    if (c.stopped) rows += step(true, "Stopped at " + c.pct + "%", "Ended early");
    else {
      rows += step(c.pct >= 80, notify ? "80% · Telegram message" : "80%", when(80));
      rows += step(c.done, "100% · move the car", when(100));
    }
    rows += step(false, A.config.idleFreeMin + " free minutes at the bay", "Then " + A.fmt(A.config.idleFeePerMin) + " so'm a minute");
    return rows;
  }
  // Demo session: the battery fills to 100% like a time-lapse (APP.chargeState), then the bay is free for 10 minutes.
  function renderCharging(countUp) {
    lastSteps = "";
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
      set("ch-cost", A.costLabel(c.kwh));
      var notify = A.store.get("notify80", true);
      var steps = stepsHTML(active, c, notify);
      if (steps !== lastSteps) { $("ch-steps").innerHTML = steps; lastSteps = steps; }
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
  function moreText(left) { return left === 1 ? "1 more charge" : left + " more charges"; }
  // Top: the next reward you are working towards, with one segment per charge. Below: every reward,
  // with "Get" once you have enough charges. The treats are line drawings (Rewards.icon), not stickers.
  function renderRewards() {
    var n = R.charges();
    var byCost = R.partners.slice().sort(function (a, b) { return a.cost - b.cost; });
    var next = byCost.filter(function (p) { return p.cost > n; })[0];
    var goal = next || byCost[byCost.length - 1], segs = "";
    for (var i = 0; i < goal.cost; i++) segs += '<i class="' + (i < n ? "on" : "") + '"></i>';
    $("rw-next").innerHTML =
      '<div class="rw-next-top"><span class="rw-next-label">' + (next ? "Next reward" : "All rewards are ready") + "</span>" +
        '<span class="rw-next-count" id="rw-count">' + chargesText(n) + "</span></div>" +
      '<div class="rw-next-main"><span class="rw-next-icon">' + R.icon(goal, 26) + "</span>" +
        '<span class="rw-next-name"><span>' + A.esc(goal.reward) + '</span> · <span translate="no">' + A.esc(goal.venue) + "</span></span></div>" +
      '<span class="rw-segs" aria-hidden="true">' + segs + "</span>" +
      '<span class="rw-next-left">' + (next ? moreText(next.cost - n) : "Pick one below") + "</span>";
    $("rw-offers").innerHTML = byCost.map(function (p) {
      var ready = n >= p.cost;
      return '<div class="item rw-item"><span class="rw-icon" aria-hidden="true">' + R.icon(p, 22) + "</span>" +
        '<span class="grow"><span class="t-title">' + A.esc(p.reward) + '</span><span class="t-sub"><span translate="no">' + A.esc(p.venue) + "</span> · <span>" + p.cost + " charges</span></span></span>" +
        (ready
          ? '<button type="button" class="btn btn-dark sm" data-take="' + p.id + '">Get</button>'
          : '<span class="rw-of">' + Math.min(n, p.cost) + "/" + p.cost + "</span>") +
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
      return '<a class="item" href="#coupon/' + c.code + '"><span class="rw-icon sm" aria-hidden="true">' + R.icon(p, 18) + "</span>" +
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
  // Partners are chains with many branches, so the map searches for the venue around you rather than one address.
  function venueMapUrl(venue) {
    return "https://yandex.uz/maps/?ll=" + here.lng + "%2C" + here.lat + "&amp;z=14&amp;text=" + encodeURIComponent(venue);
  }
  // The coupon to show at the till: QR code (opens the cashier page) and the same code as 9 digits.
  function openCoupon(code) {
    var info = R.inspect(code);
    var mine = R.coupons().some(function (c) { return c.code === code; });
    if (!info.ok || !mine) { go("#wallet"); return; }
    var p = info.partner, off = info.used || info.expired;
    $("coupon-panel").innerHTML =
      '<div class="grab"></div>' +
      '<div class="cp-head"><span class="rw-icon lg" aria-hidden="true">' + R.icon(p, 28) + "</span>" +
        '<span class="grow"><h2 class="panel-title" id="cp-title">' + A.esc(p.reward) + '</h2><span class="t-sub" translate="no">' + A.esc(p.venue) + "</span></span></div>" +
      '<div class="cp-qr' + (off ? " is-off" : "") + '">' + A.qrSvg(R.link(code)) +
        (info.used ? '<span class="cp-stamp"><span>Used</span></span>' : info.expired ? '<span class="cp-stamp grey"><span>Expired</span></span>' : "") + "</div>" +
      '<div class="cp-code" translate="no">' + R.pretty(code) + "</div>" +
      '<p class="t-sub cp-note">' + (info.used ? "Used · " + A.when(info.used.at)
        : info.expired ? "Expired" : "Show this at the cashier. They scan the QR code or type the digits.") + "</p>" +
      (off ? "" : '<p class="cp-until">Valid until ' + info.validUntil + "</p>") +
      '<div class="panel-actions">' +
        // "Let's go": the venue's branches near you in Yandex Maps, where one tap builds the route.
        (off ? "" : '<a class="btn btn-soft block" href="' + venueMapUrl(p.venue) + '" target="_blank" rel="noopener">' + ICON.nav + "Let's go</a>") +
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
  var PLUS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  // One row of the activity list. "base" is where it opens: #receipt/3 from the wallet, #history/3 from History.
  function activityRow(e, i, base) {
    if (e.type === "topup") {
      return '<a class="item" href="' + base + i + '"><span class="tile sm grey">' + PLUS + "</span>" +
        '<span class="grow"><span class="t-title">Top-up · ' + A.esc(e.method) + '</span><span class="t-sub">' + A.when(e.at) + "</span></span>" +
        '<span class="t-title green">+' + A.fmt(e.amount) + "</span></a>";
    }
    var st = findStation(e.stationId);
    return '<a class="item" href="' + base + i + '"><span class="tile sm green">' + A.icon.bolt("#15A05A", 16) + "</span>" +
      '<span class="grow"><span class="t-title">' + A.esc(st ? st.name : "Charging") + '</span><span class="t-sub">' + A.when(e.at) + " · " + A.dec(e.kwh, 1) + " kWh</span></span>" +
      '<span class="t-title">−' + A.sessionCostLabel(e) + "</span></a>";
  }
  function noActivity() {
    return '<div class="empty"><strong>No activity yet</strong><span class="t-sub">Top-ups and charging sessions show up here.</span>' +
      '<a class="btn btn-dark sm" href="#topup">Top up</a></div>';
  }
  function renderWallet() {
    renderRewards();
    $("w-balance").textContent = A.fmt(A.balance());
    var list = A.activity();
    $("w-activity").innerHTML = list.length
      ? list.slice(0, 10).map(function (e, i) { return activityRow(e, i, "#receipt/"); }).join("")
      : noActivity();
  }
  $("w-auto").addEventListener("click", function () {
    A.toast("Auto top-up is coming soon");
  });

  /* ---------- Payments inside the app: top up, cards, history, receipts ----------
     The phone app never sends you to the full website to pay. Everything opens in #pay-panel:
       #topup          amount + saved card, Payme or Click, and Apple Pay (Apple's own button)
       #topup/add      add a card while topping up (it is picked for this top-up)
       #cards          the Cards screen; #cards/add adds a card there
       #history        every top-up and charge; #history/3 or #receipt/3 opens one receipt
       #receipt/done   the receipt straight after a charge (Done goes back to the map)
     Demo only: no money moves and no card is checked or charged. A saved card keeps only its brand,
     last 4 digits and expiry on this phone, like the token a payment provider gives back after the
     SMS check. The full number is cleared from the page as soon as it has been read. */
  var AMOUNTS = [50000, 100000, 200000, 500000];
  var WALLET_APPS = [{ id: "Payme", letter: "P" }, { id: "Click", letter: "C" }];
  var tp = { amt: 100000, busy: false };

  function cards() { return A.store.get("cards", []); }
  function findCard(id) { return cards().filter(function (c) { return c.id === id; })[0] || null; }
  function cardLabel(c) { return c.brand + " •• " + c.last4; }
  // What a top-up uses: "card:<id>", "Payme" or "Click". The main card (first in the list) unless you picked something else.
  function payWith() {
    var w = A.store.get("payWith", "");
    if (/^card:/.test(w) && findCard(w.slice(5))) return w;
    if (w === "Payme" || w === "Click") return w;
    var list = cards();
    return list.length ? "card:" + list[0].id : "Payme";
  }
  function payLabel(w) { var c = /^card:/.test(w) && findCard(w.slice(5)); return c ? cardLabel(c) : w; }
  function brandClass(brand) { return "b-" + String(brand).toLowerCase(); }
  function cardBrand(digits) {
    if (/^8600/.test(digits)) return "Uzcard";
    if (/^9860/.test(digits)) return "Humo";
    if (/^4/.test(digits)) return "Visa";
    if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
    return "";
  }
  function cardSub(c) { return c.exp ? "Expires " + c.exp : "Demo card"; }
  // A small card picture: the brand's colours and its name in words (no logos).
  function miniCard(c) {
    return '<span class="cc-mini ' + brandClass(c.brand) + '" aria-hidden="true" translate="no">' + (c.brand === "Mastercard" ? "MC" : A.esc(c.brand)) + "</span>";
  }
  function busy(btn, on, label) {                       // spinner on a button while "the provider" works
    btn.disabled = on;
    btn.classList.toggle("is-busy", on);
    if (on) btn.innerHTML = '<span class="spinner"></span>' + A.esc(label);
    else btn.textContent = label;
  }
  function openPay(html, back) {
    $("pay-backdrop").setAttribute("href", back);
    var panel = $("pay-panel");
    panel.innerHTML = html;
    panel.scrollTop = 0;
    $("pay-overlay").classList.remove("hidden");
  }
  function sheetTop(title, back) {
    return '<div class="grab"></div><div class="sheet-top"><h2 class="panel-title" id="pay-title">' + title + "</h2>" +
      '<a class="icon-btn" href="' + back + '" aria-label="Close">' + ICON.close + "</a></div>";
  }

  /* Top up */
  function payButtonText() { return "Pay " + A.fmt(tp.amt) + " so'm"; }
  function openTopup() {
    tp.busy = false;
    var w = payWith(), list = cards();
    function row(id, icon, title, sub) {
      var on = w === id;
      return '<button type="button" class="item pay-opt' + (on ? " selected" : "") + '" role="radio" aria-checked="' + on + '" data-pay="' + id + '">' + icon +
        '<span class="grow"><span class="t-title" translate="no">' + A.esc(title) + '</span><span class="t-sub">' + sub + "</span></span>" +
        '<span class="radio-dot"></span></button>';
    }
    // Your own cards first (one tap, like Apple Pay), then the wallet apps.
    var mine = list.map(function (c, i) {
      return row("card:" + c.id, miniCard(c), cardLabel(c), (i === 0 ? "Main card · " : "") + cardSub(c));
    }).join("");
    var apps = WALLET_APPS.map(function (m) {
      return row(m.id, '<span class="tile sm grey pay-letter" aria-hidden="true">' + m.letter + "</span>", m.id, "Wallet app");
    }).join("");
    var dark = document.documentElement.getAttribute("data-theme") === "dark";
    var apLang = A.lang() === "ru" ? ' locale="ru-RU"' : A.lang() === "uz" ? ' type="plain"' : ' locale="en-US"';
    openPay(sheetTop("Top up", "#wallet") +
      '<p class="t-sub tp-bal"><span>Balance</span> <b><span translate="no">' + A.fmt(A.balance()) + "</span> so'm</b></p>" +
      '<div class="tp-amounts" role="radiogroup" aria-label="Amount">' + AMOUNTS.map(function (v) {
        return '<button type="button" class="tp-amt" role="radio" aria-checked="' + (tp.amt === v) + '" data-amt="' + v + '">' + A.fmt(v) + "</button>";
      }).join("") + "</div>" +
      '<label class="field"><span>Other amount</span><input id="tp-custom" type="text" inputmode="numeric" autocomplete="off" placeholder="Enter amount" value="' + (AMOUNTS.indexOf(tp.amt) === -1 ? tp.amt : "") + '"></label>' +
      '<div class="pay-groups" role="radiogroup" aria-label="Pay with">' +
        '<h3 class="sec">Top up with your card</h3>' +
        '<div class="pay-list">' + mine +
          '<a class="item add-row" href="#topup/add"><span class="tile sm green">' + PLUS + '</span><span class="grow"><span class="t-title normal">Add a card</span>' +
          (list.length ? "" : '<span class="t-sub">Pay in one tap next time</span>') + "</span></a></div>" +
        '<h3 class="sec">Other ways to pay</h3>' +
        '<div class="pay-list">' + apps + "</div></div>" +
      '<button class="btn btn-dark lg block" type="button" id="tp-pay">' + payButtonText() + "</button>" +
      '<div class="ap-wrap' + (window.customElements && customElements.get("apple-pay-button") ? "" : " hidden") + '" id="ap-wrap">' +
        '<div class="or-rule"><span>or</span></div>' +
        '<apple-pay-button id="apple-pay" buttonstyle="' + (dark ? "white" : "black") + '" type="top-up"' + apLang + "></apple-pay-button></div>" +
      '<p class="t-sub small tp-note">Example flow: no real money moves.</p>', "#wallet");
  }
  function setAmount(v) {
    tp.amt = v;
    document.querySelectorAll("#pay-panel [data-amt]").forEach(function (b) { b.setAttribute("aria-checked", String(Number(b.dataset.amt) === v)); });
    var btn = $("tp-pay");
    if (btn && !tp.busy) btn.textContent = payButtonText();
  }
  function amountOk() {
    if (tp.amt >= 1000 && tp.amt <= 10000000) return true;
    A.toast(tp.amt < 1000 ? "Enter an amount of at least 1 000 so'm" : "The amount must be from 1 000 to 10 000 000 so'm");
    return false;
  }
  function topupDone(amount, label) {
    A.addBalance(amount);
    A.addActivity({ type: "topup", amount: amount, method: label });
    renderWallet();
    openPay('<div class="grab"></div><div class="pay-done">' +
      '<span class="done-tick">' + A.icon.check(30) + "</span>" +
      '<h2 class="panel-title" id="pay-title">Wallet topped up</h2>' +
      '<p class="t-sub">+' + A.fmt(amount) + " so'm via " + A.esc(label) + " · New balance " + A.fmt(A.balance()) + " so'm</p></div>" +
      '<a class="btn btn-dark lg block" href="#wallet">Done</a>', "#wallet");
  }
  $("pay-panel").addEventListener("click", function (e) {
    var amt = e.target.closest("[data-amt]");
    if (amt) { $("tp-custom").value = ""; setAmount(Number(amt.dataset.amt)); return; }
    var opt = e.target.closest("[data-pay]");
    if (opt && !tp.busy) {
      A.store.set("payWith", opt.dataset.pay);
      document.querySelectorAll("#pay-panel [data-pay]").forEach(function (b) {
        var on = b === opt;
        b.classList.toggle("selected", on);
        b.setAttribute("aria-checked", String(on));
      });
      return;
    }
    if (e.target.closest("#tp-pay")) {
      if (tp.busy || !amountOk()) return;
      var w = payWith(), label = payLabel(w), amount = tp.amt, btn = $("tp-pay");
      tp.busy = true;
      // A saved card pays in one tap (the provider keeps a token); Payme and Click would open their app to confirm.
      busy(btn, true, /^card:/.test(w) ? "Paying…" : "Paying with " + label + "…");
      setTimeout(function () { tp.busy = false; topupDone(amount, label); }, 1300);
      return;
    }
    var share = e.target.closest("[data-share]");
    if (share) shareReceipt(share.dataset.share);
  });
  $("pay-panel").addEventListener("input", function (e) {
    if (e.target.id === "tp-custom") {
      var d = e.target.value.replace(/\D/g, "").slice(0, 8);
      e.target.value = d;
      var v = parseInt(d, 10);
      if (v > 0) setAmount(v); else if (!d) setAmount(100000);
    } else if (e.target.id === "ac-num") {
      var n = e.target.value.replace(/\D/g, "").slice(0, 16);
      e.target.value = n.replace(/(\d{4})(?=\d)/g, "$1 ");
      if (!acPicked && cardBrand(n)) acBrand = cardBrand(n);   // 8600… looks like Uzcard, 9860… like Humo
      $("ac-num-f").classList.remove("invalid");
      previewCard();
    } else if (e.target.id === "ac-exp") {
      var x = e.target.value.replace(/\D/g, "").slice(0, 4);
      e.target.value = x.length > 2 ? x.slice(0, 2) + "/" + x.slice(2) : x;
      $("ac-exp-f").classList.remove("invalid");
      previewCard();
    }
  });
  // Apple Pay: the SDK loads after the page, so its button may appear once the sheet is already open.
  if (window.customElements) customElements.whenDefined("apple-pay-button").then(function () {
    var wrap = $("ap-wrap");
    if (wrap) wrap.classList.remove("hidden");
  });
  $("pay-panel").addEventListener("click", function (e) {
    if (!e.target.closest("apple-pay-button")) return;
    var wrap = $("ap-wrap"), amount = tp.amt;
    if (tp.busy || !amountOk()) return;
    tp.busy = true;
    wrap.classList.add("is-busy");
    setTimeout(function () { tp.busy = false; topupDone(amount, "Apple Pay"); }, 1300);
  });

  /* Add a card (a mock-up for the demo): pick the type, type the number, the expiry if you like.
     The card picture on top fills in as you type. Any 16 digits work; nothing is checked. */
  var BRANDS = ["Uzcard", "Humo", "Visa", "Mastercard"];
  var acBrand = "Uzcard", acPicked = false;            // acPicked: the type was chosen by hand, so typing won't change it
  function previewCard() {
    var digits = ($("ac-num").value || "").replace(/\D/g, "");
    var shown = (digits + "••••••••••••••••").slice(0, 16).replace(/(.{4})(?=.)/g, "$1 ");
    var pic = $("ac-preview");
    pic.className = "bank-card still " + brandClass(acBrand);
    pic.querySelector(".bc-brand").textContent = acBrand;
    pic.querySelector(".bc-num").textContent = shown;
    pic.querySelector(".bc-exp").textContent = $("ac-exp").value || "MM/YY";
    document.querySelectorAll("#ac-types [data-type]").forEach(function (b) { b.setAttribute("aria-checked", String(b.dataset.type === acBrand)); });
  }
  function openAddCard(back) {
    acBrand = "Uzcard";
    acPicked = false;
    openPay('<form id="ac-form" class="ac-form" novalidate data-back="' + back + '">' + sheetTop("Add a card", back) +
      '<div class="bank-card still b-uzcard" id="ac-preview" aria-hidden="true" translate="no"><div class="bc-top"><span class="bc-chip"></span><span class="bc-brand">Uzcard</span></div>' +
        '<div class="bc-num">•••• •••• •••• ••••</div><div class="bc-bottom"><span></span><span class="bc-exp">MM/YY</span></div></div>' +
      '<div class="ac-types" id="ac-types" role="radiogroup" aria-label="Card type">' + BRANDS.map(function (b) {
        return '<button type="button" role="radio" aria-checked="' + (b === acBrand) + '" data-type="' + b + '">' + miniCard({ brand: b }) + '<span translate="no">' + b + "</span></button>";
      }).join("") + "</div>" +
      '<label class="field" id="ac-num-f"><span>Card number</span><input id="ac-num" type="text" inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000" maxlength="19"></label>' +
      '<label class="field" id="ac-exp-f"><span>Expires (optional)</span><input id="ac-exp" type="text" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY" maxlength="5"></label>' +
      '<button class="btn btn-dark lg block" type="submit" id="ac-save">Add card</button>' +
      '<p class="t-sub small tp-note">Demo: no card is checked or charged. Only the last 4 digits and the expiry stay on this phone.</p>' +
      "</form>", back);
    setTimeout(function () { var i = $("ac-num"); if (i) i.focus(); }, 350);
  }
  $("pay-panel").addEventListener("click", function (e) {
    var b = e.target.closest("#ac-types [data-type]");
    if (!b) return;
    acBrand = b.dataset.type;
    acPicked = true;
    previewCard();
  });
  $("pay-panel").addEventListener("submit", function (e) {
    if (e.target.id !== "ac-form") return;
    e.preventDefault();
    var back = e.target.dataset.back, save = $("ac-save");
    var digits = $("ac-num").value.replace(/\D/g, ""), exp = $("ac-exp").value;
    if (save.disabled) return;
    if (digits.length !== 16) {
      $("ac-num-f").classList.add("invalid");
      A.toast("Enter all 16 digits of the card");
      $("ac-num").focus();
      return;
    }
    if (exp && !/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp)) {
      $("ac-exp-f").classList.add("invalid");
      A.toast("Check the expiry date, for example 08/29");
      $("ac-exp").focus();
      return;
    }
    var c = { brand: acBrand, last4: digits.slice(-4), exp: exp };
    $("ac-num").value = "";                               // the full number is not kept anywhere
    busy(save, true, "Processing…");
    setTimeout(function () {
      var list = cards();
      if (!$("ac-form")) return;                          // the sheet was closed meanwhile
      var same = list.filter(function (x) { return x.brand === c.brand && x.last4 === c.last4 && x.exp === c.exp; })[0];
      if (same) {
        A.toast("This card is already added");
      } else {
        same = { id: Date.now().toString(36), brand: c.brand, last4: c.last4, exp: c.exp };
        list.push(same);                                  // the first card you add is the main one
        A.store.set("cards", list);
        A.toast("Card added");
      }
      if (back === "#topup") A.store.set("payWith", "card:" + same.id);   // added while topping up: pay with it
      go(back);
    }, 800);
  });

  /* Cards screen */
  function renderCards() {
    var list = cards();
    // Every card as a picture you can swipe through; the first one is the main card.
    $("cards-main").innerHTML = list.length
      ? '<div class="card-row-pics' + (list.length === 1 ? " one" : "") + '">' + list.map(function (c, i) {
          return '<div class="bank-card ' + brandClass(c.brand) + '" translate="no"><div class="bc-top"><span class="bc-chip"></span><span class="bc-brand">' + A.esc(c.brand) + "</span></div>" +
            '<div class="bc-num">•••• •••• •••• ' + A.esc(c.last4) + '</div><div class="bc-bottom"><span translate="yes">' + (i === 0 ? "Main card" : "") + "</span><span>" + A.esc(c.exp) + "</span></div></div>";
        }).join("") + "</div>"
      : '<a class="bank-card empty-card" href="#cards/add"><span class="t-title">No cards yet</span><span class="t-sub">Add a card to top up in one tap.</span></a>';
    $("cards-list").innerHTML = list.map(function (c, i) {
      return '<div class="item card-row">' + miniCard(c) +
        '<span class="grow"><span class="t-title" translate="no">' + A.esc(cardLabel(c)) + '</span><span class="t-sub">' + A.esc(cardSub(c)) + "</span></span>" +
        (i === 0 ? '<span class="pill free">Primary</span>' : '<button type="button" class="pill-btn" data-main="' + c.id + '">Make main</button>') +
        '<button type="button" class="icon-btn sm" data-remove="' + c.id + '" aria-label="Remove ' + A.esc(cardLabel(c)) + '">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>';
    }).join("") +
      '<a class="item green add-row" href="#cards/add"><span class="tile sm green">' + PLUS + '</span><span class="grow"><span class="t-title normal">Add a card</span></span></a>';
  }
  $("cards-list").addEventListener("click", function (e) {
    var mk = e.target.closest("[data-main]"), rm = e.target.closest("[data-remove]");
    if (!mk && !rm) return;
    var list = cards(), id = (mk || rm).dataset[mk ? "main" : "remove"];
    var c = list.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    list = list.filter(function (x) { return x.id !== id; });
    if (mk) { list.unshift(c); A.store.set("payWith", "card:" + c.id); A.toast("Main card · " + cardLabel(c)); }
    else A.toast("Card removed · " + cardLabel(c));
    A.store.set("cards", list);
    renderCards();
  });

  /* History and receipts */
  function openHistory() {
    var list = A.activity();
    openPay(sheetTop("History", "#wallet") +
      '<div class="pay-list">' + (list.length ? list.map(function (e, i) { return activityRow(e, i, "#history/"); }).join("") : noActivity()) + "</div>", "#wallet");
  }
  function kv(label, value) { return '<div class="kv"><span>' + label + "</span><span>" + value + "</span></div>"; }
  function openReceipt(e, back, justDone) {
    if (!e) { go(back); return; }
    var no = (e.type === "topup" ? "T-" : "R-") + String(e.at).slice(-8);
    if (e.type === "topup") {
      openPay(sheetTop("Receipt", back) +
        '<div class="rc-total"><span class="t-sub">Top-up</span><strong class="green">+' + A.fmt(e.amount) + " <small>so'm</small></strong></div>" +
        '<div class="kv-list">' + kv("Paid with", '<span translate="no">' + A.esc(e.method) + "</span>") + kv("Time", A.when(e.at)) + kv("Receipt", no) + "</div>" +
        '<a class="btn btn-dark lg block" href="' + back + '">Done</a>', back);
      return;
    }
    var st = findStation(e.stationId), conn = C[e.connType] ? C[e.connType].name : "";
    var started = e.startedAt || e.at - e.secs * 1000;
    openPay('<div class="grab"></div>' +
      (justDone
        ? '<div class="pay-done"><span class="done-tick">' + A.icon.check(30) + '</span><h2 class="panel-title" id="pay-title">Charging complete</h2></div>'
        : '<div class="sheet-top"><h2 class="panel-title" id="pay-title">Receipt</h2><a class="icon-btn" href="' + back + '" aria-label="Close">' + ICON.close + "</a></div>") +
      '<p class="t-sub rc-head">' + A.esc(st ? st.name : "Charging") + " · " + conn + " · Bay " + (e.bay || 1) + " · " + A.when(e.at) + "</p>" +
      '<div class="rc-total"><span class="t-sub">Total paid</span><strong>' + A.sessionCostLabel(e) + " <small>so'm</small></strong></div>" +
      '<div class="kv-list">' +
        kv("Energy", A.dec(e.kwh, 1) + " kWh") +
        kv("Duration", Math.floor(e.secs / 60) + ":" + String(e.secs % 60).padStart(2, "0")) +
        kv("Battery", e.from + "% → " + e.to + "%") +
        kv("Price", A.priceLabel() + " so'm / kWh") +
        (e.idleFee ? kv("Idle fee", A.fmt(e.idleFee) + " so'm · " + e.idleMins + " min") : "") +
        (e.stamp ? '<div class="kv"><span>Rewards</span><a class="green" href="#rewards">+1 charge' + (justDone ? " · you have " + A.rewardCharges() : "") + "</a></div>" : "") +
        kv("Paid with", "Wallet") +
        kv("Started · Ended", A.clock(started) + " · " + A.clock(e.at)) +
        kv("Receipt", no) +
      "</div>" +
      '<div class="panel-actions"><div class="row">' +
        '<button type="button" class="btn btn-soft" data-share="' + e.at + '">Share</button>' +
        '<a class="btn btn-dark" href="' + back + '">Done</a></div></div>', back);
  }
  function shareReceipt(at) {
    var e = A.activity().filter(function (x) { return String(x.at) === String(at); })[0];
    if (!e) return;
    var st = findStation(e.stationId);
    var text = A.t(A.config.brand + " receipt: " + (st ? st.name : "") + ", " + A.dec(e.kwh, 1) + " kWh, " + Math.floor(e.secs / 60) + ":" + String(e.secs % 60).padStart(2, "0"));
    if (navigator.share) navigator.share({ title: A.t("Charging receipt"), text: text }).catch(function () { /* closed */ });
    else if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { A.toast("Receipt summary copied"); }, function () { A.toast(text); });
    else A.toast(text);
  }

  /* ---------- My car (#car): brand, model and connectors, inside the app ----------
     Picking a brand fills in its usual connectors and suggests popular models; you can change both.
     The card on top says how many stations on the map fit as you go. Saved as "car", like the full website. */
  var CAR_BRANDS = [
    { name: "BYD", models: ["Song Plus", "Han", "Seal", "Atto 3"], conns: ["gbt", "type2"] },
    { name: "Zeekr", models: ["001", "7X", "X"], conns: ["gbt", "type2"] },
    { name: "Chery", models: ["eQ7"], conns: ["gbt", "type2"] },
    { name: "Changan", models: ["Deepal S7"], conns: ["gbt", "type2"] },
    { name: "Li Auto", models: ["L7", "L9"], conns: ["gbt", "type2"] },
    { name: "Hyundai", models: ["Ioniq 5", "Ioniq 6", "Kona Electric"], conns: ["ccs2", "type2"] },
    { name: "Kia", models: ["EV6", "EV9"], conns: ["ccs2", "type2"] },
    { name: "Tesla", models: ["Model 3", "Model Y"], conns: ["ccs2", "type2"] },
    { name: "Other", models: [], conns: null }
  ];
  // Photos of the cars on the profile card: front-facing photos from Wikimedia Commons with the
  // background removed (mobile/cars/*.webp). Their free licences ask for the author's name and a note
  // that the photo was changed, so the card shows a credit line. "Brand Model" -> { src, by, lic, page }.
  // A car without a photo here keeps the line drawing.
  var CAR_PHOTOS = {
    "BYD Song Plus": { src: "cars/byd-song-plus.webp", by: "Nikolai Bulykin", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:%D0%91%D1%83%D1%85%D0%B0%D1%80%D0%B0,_BYD_Song_Plus_%D0%BD%D0%B0_%D0%A0%D1%83%D1%88%D0%BD%D0%BE%D0%B8-%D0%9D%D0%B0%D0%BC%D0%B0%D0%B7%D0%B3%D0%BE%D1%85%D0%B5.jpg" },
    "BYD Han": { src: "cars/byd-han.webp", by: "Evnerd", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:BYD_Han_EV_20210214.jpg" },
    "BYD Seal": { src: "cars/byd-seal.webp", by: "Alexander-93", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:BYD_Seal_IAA_2023_1X7A0501.jpg" },
    "BYD Atto 3": { src: "cars/byd-atto-3.webp", by: "Alexander Migl", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:BYD_Atto_3_1X7A6495.jpg" },
    "Zeekr 001": { src: "cars/zeekr-001.webp", by: "Юрий Д.К.", lic: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Moscow_-_Zeekr_001_-_2025-9.jpg" },
    "Zeekr 7X": { src: "cars/zeekr-7x.webp", by: "JustAnotherCarDesigner", lic: "CC0", page: "https://commons.wikimedia.org/wiki/File:Zeekr_7X_005_(cropped).jpg" },
    "Zeekr X": { src: "cars/zeekr-x.webp", by: "Matti Blume", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Zeekr_X,_Almaty_(LRM_20240331_124050).jpg" },
    "Chery eQ7": { src: "cars/chery-eq7.webp", by: "JustAnotherCarDesigner", lic: "CC0", page: "https://commons.wikimedia.org/wiki/File:Chery_eQ7_003.jpg" },
    "Changan Deepal S7": { src: "cars/changan-deepal-s7.webp", by: "User3204", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:2023_Chang%27an_Shenlan_S7.jpg" },
    "Li Auto L7": { src: "cars/li-auto-l7.webp", by: "JustAnotherCarDesigner", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Li_Auto_L7_001.jpg" },
    "Li Auto L9": { src: "cars/li-auto-l9.webp", by: "JustAnotherCarDesigner", lic: "CC0", page: "https://commons.wikimedia.org/wiki/File:Li_Auto_L9_II_001.jpg" },
    "Hyundai Ioniq 5": { src: "cars/hyundai-ioniq-5.webp", by: "Alexander-93", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Hyundai_Ioniq_5_1X7A7085.jpg" },
    "Hyundai Ioniq 6": { src: "cars/hyundai-ioniq-6.webp", by: "Alexander-93", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Hyundai_Ioniq_6_Auto_Zuerich_2023_1X7A0904.jpg" },
    "Hyundai Kona Electric": { src: "cars/hyundai-kona-electric.webp", by: "PantheraLeo1359531", lic: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Hyundai_Kona_Electric_20240502_HOF2548_RAW-Export_cens.png" },
    "Kia EV6": { src: "cars/kia-ev6.webp", by: "Alexander Migl", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Kia_EV6_Automesse_Ludwigsburg_2022_1X7A5931.jpg" },
    "Kia EV9": { src: "cars/kia-ev9.webp", by: "Alexander-93", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Kia_EV9_1X7A2472.jpg" },
    "Tesla Model 3": { src: "cars/tesla-model-3.webp", by: "Alexander-93", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Tesla_Model_3_(2023)_IMG_9488_(cropped).jpg" },
    "Tesla Model Y": { src: "cars/tesla-model-y.webp", by: "Alexander Migl", lic: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Tesla_Model_Y_(2025)_MYLE_Festival_2025_DSC_9565.jpg" }
  };
  var CAR_ICON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v3H3z"/></svg>';
  var carDraft = null, carBack = "#map";
  function carBrand(name) { return CAR_BRANDS.filter(function (b) { return b.name === name; })[0] || CAR_BRANDS[CAR_BRANDS.length - 1]; }
  function openCar(back) {
    carBack = back;
    carDraft = { brand: carBrand(car.brand).name, model: car.model, conns: car.conns.slice() };
    openPay(sheetTop("My car", back) +
      '<div class="car-preview"><span class="tile dark">' + CAR_ICON + '</span>' +
        '<span class="grow"><strong id="car-title"></strong><span class="t-sub" id="car-conns"></span></span>' +
        '<span class="car-fit"><b id="car-fit"></b><span class="t-sub">example stations fit this car</span></span></div>' +
      '<h3 class="sec">Brand</h3>' +
      '<div class="chip-wrap" id="car-brands" role="radiogroup" aria-label="Brand">' + CAR_BRANDS.map(function (b) {
        return '<button type="button" class="chip" role="radio" data-car-brand="' + A.esc(b.name) + '"' + (b.name === "Other" ? "" : ' translate="no"') + ">" + A.esc(b.name) + "</button>";
      }).join("") + "</div>" +
      '<label class="field"><span>Model</span><input id="car-model" type="text" autocomplete="off" maxlength="30" placeholder="e.g. Song Plus" value="' + A.esc(carDraft.model) + '"></label>' +
      '<div class="chip-wrap" id="car-models"></div>' +
      '<h3 class="sec">Connectors your car supports</h3>' +
      '<div class="conn-grid" id="car-conns-pick">' + Object.keys(C).map(function (id) {
        return '<button type="button" class="conn-opt" aria-pressed="false" data-car-conn="' + id + '"><span class="conn-tick">' + A.icon.check(11) + "</span>" +
          '<strong translate="no">' + C[id].name + '</strong><span class="t-sub">' + C[id].note + "</span></button>";
      }).join("") + "</div>" +
      '<button class="btn btn-dark lg block" type="button" id="car-save">Save car</button>', back);
    updateCar();
  }
  function updateCar() {
    var d = carDraft, b = carBrand(d.brand), model = d.model.trim();
    $("car-title").textContent = ((d.brand === "Other" ? "" : d.brand + " ") + model).trim() || "Your car";
    $("car-conns").textContent = d.conns.length ? d.conns.map(function (id) { return C[id].name; }).join(" · ") : "No connectors picked";
    $("car-fit").textContent = (d.conns.length ? S.filter(function (st) { return A.status(st, d).kind !== "none"; }).length : 0) + " / " + S.length;
    document.querySelectorAll("#car-brands [data-car-brand]").forEach(function (x) { x.setAttribute("aria-checked", String(x.dataset.carBrand === d.brand)); });
    $("car-models").innerHTML = b.models.map(function (m) {
      return '<button type="button" class="chip sm" aria-pressed="' + (m === model) + '" data-car-model="' + A.esc(m) + '" translate="no">' + A.esc(m) + "</button>";
    }).join("");
    document.querySelectorAll("#car-conns-pick [data-car-conn]").forEach(function (x) { x.setAttribute("aria-pressed", String(d.conns.indexOf(x.dataset.carConn) !== -1)); });
    var ok = d.conns.length > 0, save = $("car-save");
    save.disabled = !ok;
    save.textContent = ok ? "Save car" : "Pick at least one connector";
  }
  $("pay-panel").addEventListener("click", function (e) {
    if (!carDraft || !$("car-save")) return;
    var d = carDraft, el;
    if ((el = e.target.closest("[data-car-brand]"))) {
      if (el.dataset.carBrand === d.brand) return;
      var b = carBrand(el.dataset.carBrand);
      d.brand = b.name;
      d.model = b.models[0] || "";
      $("car-model").value = d.model;
      if (b.conns) d.conns = b.conns.slice();            // the brand's usual connectors; you can change them
      updateCar();
    } else if ((el = e.target.closest("[data-car-model]"))) {
      d.model = el.dataset.carModel;
      $("car-model").value = d.model;
      updateCar();
    } else if ((el = e.target.closest("[data-car-conn]"))) {
      var i = d.conns.indexOf(el.dataset.carConn);
      if (i === -1) d.conns.push(el.dataset.carConn); else d.conns.splice(i, 1);
      updateCar();
    } else if (e.target.closest("#car-save")) {
      if (!d.conns.length) return;
      car = { brand: d.brand, model: d.model.trim() || "Model", conns: d.conns.slice() };
      A.store.set("car", car);
      carDraft = null;
      $("car-label").textContent = A.carLabel(car);
      renderList();
      renderPins();
      A.toast("Car saved");
      go(carBack);
    }
  });
  $("pay-panel").addEventListener("input", function (e) {
    if (e.target.id !== "car-model" || !carDraft) return;
    carDraft.model = e.target.value;
    updateCar();
  });

  /* ---------- Account: sign in with Telegram (demo) ----------
     A real version opens the Volt bot (APP.config.telegramBot); the bot shares the phone number and the
     wallet, cards and car sync to every phone. Here "signing in" only keeps the name on this phone. */
  var TG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="m21 4-18 7 6 2 2 6 3-4 5 4 2-15z"/></svg>';
  function account() { return A.store.get("account", null); }
  function initials(name) {
    return String(name).trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join("").toUpperCase();
  }
  function openAccount() {
    var acc = account(), panel = $("account-panel");
    if (acc) {
      panel.innerHTML = '<div class="grab"></div><div class="sheet-top"><h2 class="panel-title" id="acc-title">Account</h2>' +
        '<a class="icon-btn" href="#profile" aria-label="Close">' + ICON.close + "</a></div>" +
        '<div class="acc-me"><span class="avatar big" translate="no">' + A.esc(initials(acc.name)) + "</span>" +
        '<strong translate="no">' + A.esc(acc.name) + '</strong><span class="t-sub">Signed in with Telegram (demo)</span></div>' +
        '<p class="t-sub acc-text">On a real account your wallet, cards and car stay the same on every phone.</p>' +
        '<div class="panel-actions"><button type="button" class="btn btn-soft block" id="acc-out">Sign out</button>' +
        '<a class="btn btn-dark lg block" href="#profile">Done</a></div>';
    } else {
      panel.innerHTML = '<form id="acc-form" class="ac-form" novalidate><div class="grab"></div><div class="sheet-top"><h2 class="panel-title" id="acc-title">Sign in</h2>' +
        '<a class="icon-btn" href="#profile" aria-label="Close">' + ICON.close + "</a></div>" +
        '<p class="t-sub acc-text">Sign in with Telegram to keep your wallet, cards and car on every phone. No new password.</p>' +
        '<ol class="acc-steps"><li><b>1</b><span>Open our bot in Telegram</span></li>' +
          "<li><b>2</b><span>Tap Start and share your phone number</span></li>" +
          '<li><b class="ok">3</b><span>Your wallet and car sync on their own</span></li></ol>' +
        '<label class="field"><span>Your name</span><input id="acc-name" type="text" autocomplete="name" maxlength="30" placeholder="Your name"></label>' +
        '<button class="btn btn-dark lg block tg-btn" type="submit">' + TG + "Sign in with Telegram (demo)</button>" +
        '<p class="t-sub small tp-note">Demo: nothing is sent to Telegram. The name stays on this phone.</p></form>';
    }
    panel.scrollTop = 0;
    $("account-overlay").classList.remove("hidden");
  }
  $("account-panel").addEventListener("submit", function (e) {
    if (e.target.id !== "acc-form") return;
    e.preventDefault();
    var name = $("acc-name").value.trim().replace(/\s+/g, " ");
    if (!name) { A.toast("Enter your name"); $("acc-name").focus(); return; }
    A.store.set("account", { name: name, at: Date.now() });
    A.toast("Signed in · " + name);
    go("#profile");
  });
  $("account-panel").addEventListener("click", function (e) {
    if (!e.target.closest("#acc-out")) return;
    A.store.set("account", null);
    A.toast("Signed out");
    go("#profile");
  });

  /* ---------- Profile ---------- */
  var THEMES = [["light", "Light"], ["dark", "Dark"], ["auto", "Auto"]];
  var LANGS = [["uz", "Oʻzbek"], ["ru", "Русский"], ["en", "English"]];
  function nameOf(list, id) { return (list.filter(function (x) { return x[0] === id; })[0] || list[0])[1]; }
  function renderProfile() {
    var acc = account();
    // Top right: "Sign in", or your initials and first name once signed in (demo).
    $("p-name").textContent = acc ? acc.name.split(" ")[0] : "Log in";
    $("p-name").setAttribute("translate", acc ? "no" : "yes");
    $("p-avatar").classList.toggle("on", !!acc);
    if (acc) $("p-avatar").textContent = initials(acc.name);
    else $("p-avatar").innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';
    // The car card: name, connectors as pills, how many stations on the map fit it.
    var carName = car.brand === "Other" ? car.model : car.brand + " " + car.model;
    $("p-car").textContent = carName;
    var photo = CAR_PHOTOS[car.brand + " " + car.model], pic = $("p-car-pic");
    pic.classList.toggle("photo", !!photo);
    pic.parentNode.parentNode.classList.toggle("has-photo", !!photo);
    pic.innerHTML = photo ? '<img src="' + A.esc(photo.src) + '" alt="" loading="lazy">' : CAR_ICON.replace(/22/g, "34");
    $("p-credit").classList.toggle("hidden", !photo);
    if (photo) $("p-credit").innerHTML = '<span>Photo</span>: <a href="' + A.esc(photo.page) + '" target="_blank" rel="noopener" translate="no">' +
      A.esc(photo.by) + "</a>, " + A.esc(photo.lic) + ' · <span>background removed</span> · <span translate="no">Wikimedia Commons</span>';
    $("p-car2").textContent = carName;
    $("p-conns").innerHTML = car.conns.map(function (t) { return "<span>" + C[t].name + "</span>"; }).join("");
    var fit = S.filter(function (st) { return A.status(st, car).kind !== "none"; }).length;
    $("p-fit").textContent = "Fits " + fit + " of " + S.length + " stations";
    $("p-favs").textContent = favs.length;
    $("p-reports").textContent = Math.min(A.store.get("reports", 0), 10) + " of 10";
    $("p-theme").textContent = nameOf(THEMES, A.store.get("theme", "light"));
    $("p-lang").textContent = nameOf(LANGS, A.lang());
    $("p-lang").setAttribute("translate", "no");
    var alerts = A.store.get("alerts", { n80: true, resv: true, fav: true, low: true, news: false });
    $("p-alerts").textContent = Object.keys(alerts).filter(function (k) { return alerts[k]; }).length + " on";
  }
  $("p-reporter").addEventListener("click", function () {
    A.toast("Confirm a station's status on the map to earn the badge.");
  });
  // Theme and language open as a short list in a sheet (#theme, #language).
  function openPicker(kind) {
    var isTheme = kind === "theme", list = isTheme ? THEMES : LANGS;
    var cur = isTheme ? A.store.get("theme", "light") : A.lang();
    openPay(sheetTop(isTheme ? "Theme" : "Language", "#profile") +
      '<div class="pay-list" role="radiogroup"' + (isTheme ? "" : ' translate="no"') + ">" + list.map(function (o) {
        var on = o[0] === cur;
        return '<button type="button" class="item pay-opt' + (on ? " selected" : "") + '" role="radio" aria-checked="' + on + '" data-pick-' + kind + '="' + o[0] + '">' +
          '<span class="grow"><span class="t-title">' + o[1] + "</span>" + (o[0] === "auto" ? '<span class="t-sub">Follow the phone\'s setting</span>' : "") + "</span>" +
          '<span class="radio-dot"></span></button>';
      }).join("") + "</div>", "#profile");
  }
  $("pay-panel").addEventListener("click", function (e) {
    var t = e.target.closest("[data-pick-theme]"), l = e.target.closest("[data-pick-language]");
    if (t) { A.store.set("theme", t.dataset.pickTheme); applyTheme(); go("#profile"); }
    else if (l) {
      if (l.dataset.pickLanguage === A.lang()) { go("#profile"); return; }
      history.replaceState(null, "", "#profile");
      if (window.I18N) I18N.set(l.dataset.pickLanguage);   // saves it and reloads the page in that language
      else { A.store.set("lang", l.dataset.pickLanguage); location.reload(); }
    }
  });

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
    } else if (name === "wallet" || name === "rewards" || name === "coupon" || name === "topup" || name === "history" || (name === "receipt" && arg !== "done")) {
      showView("wallet");
      renderWallet();
      if (name === "rewards") $("rewards").scrollIntoView({ block: "start" });
      if (name === "coupon" && arg) openCoupon(arg);
      if (name === "topup") { if (arg === "add") openAddCard("#topup"); else openTopup(); }
      if (name === "history") { if (arg) openReceipt(A.activity()[Number(arg)], "#history"); else openHistory(); }
      if (name === "receipt") openReceipt(A.activity()[Number(arg)], "#wallet");
    } else if (name === "receipt") {                     // #receipt/done: straight after a charge
      showView("map");
      openReceipt(A.store.get("lastSession", null), "#map", true);
    } else if (name === "cards") {
      showView("cards");
      renderCards();
      if (arg === "add") openAddCard("#cards");
    } else if (name === "car") {                         // opened from the map chip, a station or Profile
      var from = currentView === "profile" ? "profile" : "map";
      showView(from);
      if (from === "profile") renderProfile();
      openCar("#" + from);
    } else if (name === "profile" || name === "account" || name === "theme" || name === "language") {
      showView("profile");
      renderProfile();
      if (name === "account") openAccount();
      if (name === "theme" || name === "language") openPicker(name);
    } else {
      showView("map");
      if (selected) { selected = null; renderPins(); }
    }
  }
  window.addEventListener("hashchange", route);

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
  renderList();                                          // before the map, so it fits the stations above the cards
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
