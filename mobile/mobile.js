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

  var START_PCT = 30;                                // demo battery level at the start of a session
  var KWH_PER_PCT = 0.75;                            // demo: about a 75 kWh battery
  var RING = 766.5;                                  // circumference of the charging ring

  var ICON = {
    nav: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m3 11 18-8-8 18-2-8-8-2z"/></svg>',
    clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1D1D1F" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };
  function heart(on) {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (on ? "#E5484D" : "none") + '" stroke="' + (on ? "#E5484D" : "#1D1D1F") + '" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/></svg>';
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
      if (filters.q && (st.name + " " + st.district + " " + st.id).toLowerCase().indexOf(filters.q) === -1) return false;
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
    if (name === "map" && map) setTimeout(function () { map.invalidateSize(); }, 60);
  }

  /* ---------- Glass tab bar: bubble + lens ---------- */
  var bubble = $("tab-bubble");
  var tabbar = document.querySelector(".tabbar");
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tabbar [data-tab]"));
  var lensTimer = null, lastTab = null, drag = null, skipClick = false;
  var LENS_GROW = 10;                                   // the lens is this much wider on each side

  function placeBubble(x, w) {
    bubble.style.width = w + "px";
    bubble.style.transform = "translateX(" + x + "px)";
  }
  function markUnderLens(link) {
    tabs.forEach(function (t) { t.classList.toggle("under-lens", t === link); });
  }
  function settle() {                                   // lens → calm pill on the active tab
    bubble.classList.remove("lens", "dragging");
    markUnderLens(null);
    var link = document.querySelector('.tabbar [data-tab="' + currentView + '"]');
    if (link) placeBubble(link.offsetLeft, link.offsetWidth);
  }
  // Moves the bubble to a tab. When it travels to a new tab it turns into a lens on the way, like iOS.
  function moveBubble(name) {
    var link = document.querySelector('.tabbar [data-tab="' + name + '"]');
    if (!bubble) return;
    if (!link) { bubble.classList.add("off"); return; }
    bubble.classList.remove("off");
    var first = bubble.classList.contains("instant");
    var travel = !first && lastTab && lastTab !== name && !drag;
    lastTab = name;
    clearTimeout(lensTimer);
    if (travel) {
      bubble.classList.add("lens");
      markUnderLens(link);
      placeBubble(link.offsetLeft - LENS_GROW, link.offsetWidth + LENS_GROW * 2);
      lensTimer = setTimeout(settle, 450);
    } else if (!drag) {
      placeBubble(link.offsetLeft, link.offsetWidth);
    }
    if (first) {                                        // first placement: no slide, then turn animation on
      requestAnimationFrame(function () { requestAnimationFrame(function () { bubble.classList.remove("instant"); }); });
    }
  }
  window.addEventListener("resize", function () { if (currentView) moveBubble(currentView); });

  function nearestTab(clientX) {
    var best = null, bestD = Infinity;
    tabs.forEach(function (t) {
      var r = t.getBoundingClientRect(), d = Math.abs(clientX - (r.left + r.width / 2));
      if (d < bestD) { bestD = d; best = t; }
    });
    return best;
  }
  function followFinger(clientX) {                      // the lens sits under the finger
    var bar = tabbar.getBoundingClientRect();
    var w = tabs[0].offsetWidth + LENS_GROW * 2;
    var x = clientX - bar.left - tabbar.clientLeft - w / 2;
    placeBubble(Math.max(-LENS_GROW, Math.min(tabbar.clientWidth - w + LENS_GROW, x)), w);
    markUnderLens(nearestTab(clientX));
  }
  if (bubble && tabbar) {
    tabbar.addEventListener("pointerdown", function (e) {
      if (e.button > 0 || !e.target.closest("[data-tab]")) return;   // the center scan button keeps working normally
      clearTimeout(lensTimer);
      drag = { id: e.pointerId, startX: e.clientX, moved: false };
      bubble.classList.add("lens", "dragging");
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
      bubble.classList.remove("dragging");
      if (moved && e.type === "pointerup") {
        var link = nearestTab(e.clientX);
        skipClick = true;                                // the click after a slide must not open another tab
        setTimeout(function () { skipClick = false; }, 400);
        if (link && link.getAttribute("href") !== location.hash) {
          lastTab = link.dataset.tab;                    // already there: settle instead of travelling again
          location.hash = link.getAttribute("href");
        }
      }
      lensTimer = setTimeout(settle, moved ? 380 : 200);
    };
    tabbar.addEventListener("pointerup", endDrag);
    tabbar.addEventListener("pointercancel", endDrag);
    tabbar.addEventListener("click", function (e) {
      if (skipClick && e.target.closest("[data-tab]")) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }
  function closeSheets() {
    $("station-overlay").classList.add("hidden");
    $("scan-overlay").classList.add("hidden");
  }

  /* ---------- Nearby list ---------- */
  function renderList() {
    var items = visible();
    $("count").textContent = items.length + (items.length === 1 ? " fits your car" : " fit your car");
    if (!items.length) {
      $("list").innerHTML = '<div class="empty"><strong>No stations match</strong><span class="t-sub">Try another search or clear the filters.</span>' +
        '<button type="button" class="btn btn-dark sm" data-clear>Clear filters</button></div>';
      return;
    }
    $("list").innerHTML = items.map(function (st) {
      var s = A.status(st, car), col = A.colors[s.kind];
      return '<a class="st-row" href="#station/' + st.id + '">' +
        '<span class="tile ' + col.tile + '">' + A.icon.bolt(col.pin, 18) + "</span>" +
        '<span class="grow"><span class="t-title">' + A.esc(st.name) + "</span>" +
          '<span class="t-sub">' + A.km(dist(st)) + " km · " + A.maxKw(st) + " kW · " + types(st) + "</span>" +
          (s.warn ? '<span class="t-sub warn">Drivers report a problem</span>' : "") + "</span>" +
        '<span class="st-status" style="color:' + col.text + '">' + s.label + "</span></a>";
    }).join("");
  }

  /* ---------- Map ---------- */
  function pinHTML(st, on) {
    var s = A.status(st, car), col = A.colors[s.kind];
    return '<div class="pin-wrap' + (on ? " sel" : "") + '"' + (s.kind === "none" ? ' style="opacity:.55"' : "") + ">" +
      (on ? '<span class="pin-ring" style="background:' + col.pin + '"></span>' : "") +
      '<span class="pin" style="background:' + col.pin + '">' + A.icon.bolt("#fff", on ? 20 : 14) + "</span></div>";
  }
  function pinIcon(st, on) {
    return L.divIcon({ className: "", html: pinHTML(st, on), iconSize: [48, 48], iconAnchor: [24, 24] });
  }
  function renderPins() {
    if (!map) return;
    S.forEach(function (st) {
      var on = st.id === selected;
      if (!markers[st.id]) {
        markers[st.id] = L.marker([st.lat, st.lng], { icon: pinIcon(st, on), title: st.name })
          .addTo(map)
          .on("click", function () { go("#station/" + st.id); });
      } else {
        markers[st.id].setIcon(pinIcon(st, on));
      }
      markers[st.id].setZIndexOffset(on ? 1000 : 0);
    });
  }
  function initMap() {
    if (!window.L) { $("map-fallback").classList.remove("hidden"); return; }
    map = L.map("map", { zoomControl: false, maxZoom: A.config.mapTiles.maxZoom }).setView([41.30, 69.27], 12);
    A.addTiles(map);
    me = L.marker([here.lat, here.lng], {
      icon: L.divIcon({ className: "", html: '<div class="me"><i></i><i></i></div>', iconSize: [20, 20], iconAnchor: [10, 10] }),
      interactive: false, keyboard: false
    }).addTo(map);
    renderPins();
    var pts = S.map(function (st) { return [st.lat, st.lng]; });
    pts.push([here.lat, here.lng]);
    map.fitBounds(pts, { paddingTopLeft: [30, 130], paddingBottomRight: [30, 40] });
  }
  // Moves the map so a station sits in the visible part above the bottom sheet.
  function focusStation(st) {
    if (!map) return;
    var zoom = Math.max(map.getZoom(), 13);
    var point = map.project([st.lat, st.lng], zoom).add([0, map.getSize().y * 0.25]);
    map.flyTo(map.unproject(point, zoom), zoom, { duration: 0.7 });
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
    var active = A.store.get("activeSession", null);
    if (!active || active.stationId !== id) {
      A.store.set("activeSession", { stationId: id, connType: s.best.type, bay: s.best.bay || null, kw: s.best.kw, startedAt: Date.now(), told: false });
    }
    A.store.set("lastStation", id);
    history.replaceState(null, "", "#charging");
    return true;
  }
  function stopTimer() { if (chargeTimer) { clearInterval(chargeTimer); chargeTimer = null; } }
  function renderCharging(countUp) {
    var active = A.store.get("activeSession", null);
    var st = active && findStation(active.stationId);
    $("ch-empty").classList.toggle("hidden", !!st);
    $("ch-live").classList.toggle("hidden", !st);
    stopTimer();
    if (!st) return;

    $("ch-station").textContent = st.name;
    $("ch-live-label").textContent = "Live · " + C[active.connType].name + (active.bay ? " · Bay " + active.bay : "");
    $("ch-car").textContent = car.brand + " " + car.model + " · " + C[active.connType].name + " " + active.kw + " kW";
    $("ch-notify").checked = A.store.get("notify80", true);

    var shown = countUp ? 0 : null;
    function tick() {
      var secs = Math.max(0, Math.floor((Date.now() - active.startedAt) / 1000));
      var pct = Math.min(80, START_PCT + Math.floor(secs / 3));     // demo: +1% every 3 seconds
      if (shown !== null) { shown = Math.min(pct, shown + 3); if (shown >= pct) shown = null; }
      var p = shown === null ? pct : shown;
      var done = pct >= 80;
      var kwh = (pct - START_PCT) * KWH_PER_PCT;
      $("ch-pct").textContent = p;
      $("ch-ring").setAttribute("stroke-dasharray", (RING * p / 100).toFixed(1) + " 767");
      $("ch-ring-title").textContent = "Battery at " + p + " percent";
      $("ch-sub").textContent = done ? "Reached 80%" : "80% in " + Math.max(1, Math.ceil((80 - pct) * 3 / 60)) + " min";
      $("ch-sub").style.color = done ? "var(--green-text)" : "";
      $("ch-energy").textContent = kwh.toFixed(1);
      $("ch-power").textContent = done ? 22 : Math.round(active.kw * 0.8) + (secs % 3) - 1;
      $("ch-time").textContent = Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
      $("ch-cost").textContent = A.costLabel(kwh);
      var notify = A.store.get("notify80", true);
      $("ch-notify-sub").textContent = notify ? (done ? "Telegram message sent" : "Telegram message") : "Off";
      if (done && notify && !active.told) {
        active.told = true;
        A.store.set("activeSession", active);
        A.toast("Battery reached 80%. Telegram message sent (example)");
      }
    }
    tick();
    chargeTimer = setInterval(tick, shown === null ? 1000 : 30);
    if (shown !== null) {                         // fast count-up first, then once a second
      setTimeout(function () { stopTimer(); shown = null; tick(); chargeTimer = setInterval(tick, 1000); }, 900);
    }
  }
  $("ch-notify").addEventListener("change", function () {
    A.store.set("notify80", this.checked);
  });
  $("ch-end").addEventListener("click", function () {
    var active = A.store.get("activeSession", null);
    if (!active) return;
    var secs = Math.max(1, Math.floor((Date.now() - active.startedAt) / 1000));
    var pct = Math.min(80, START_PCT + Math.floor(secs / 3));
    var session = {
      type: "session", stationId: active.stationId, connType: active.connType, bay: active.bay || 1,
      kwh: Math.round((pct - START_PCT) * KWH_PER_PCT * 10) / 10, secs: secs,
      from: START_PCT, to: pct, startedAt: active.startedAt, at: Date.now()
    };
    A.store.set("lastSession", session);
    A.addActivity(session);
    A.store.set("activeSession", null);
    stopTimer();
    location.href = "../receipt.html";
  });

  /* ---------- Wallet ---------- */
  function renderWallet() {
    $("w-balance").textContent = A.fmt(A.balance());
    var list = A.activity();
    if (!list.length) {
      $("w-activity").innerHTML = '<div class="empty"><strong>No activity yet</strong><span class="t-sub">Top-ups and charging sessions show up here.</span>' +
        '<a class="btn btn-dark sm" href="../topup.html">Top up</a></div>';
      return;
    }
    $("w-activity").innerHTML = list.slice(0, 10).map(function (e, i) {
      if (e.type === "topup") {
        return '<a class="item" href="../topup.html"><span class="tile sm grey"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1D1D1F" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span>' +
          '<span class="grow"><span class="t-title">Top up · ' + A.esc(e.method) + '</span><span class="t-sub">' + A.when(e.at) + "</span></span>" +
          '<span class="t-title green">+' + A.fmt(e.amount) + "</span></a>";
      }
      var st = findStation(e.stationId);
      return '<a class="item" href="../receipt.html?i=' + i + '"><span class="tile sm green">' + A.icon.bolt("#15A05A", 16) + "</span>" +
        '<span class="grow"><span class="t-title">' + A.esc(st ? st.name : "Charging") + '</span><span class="t-sub">' + A.when(e.at) + " · " + e.kwh.toFixed(1) + " kWh</span></span>" +
        '<span class="t-title">−' + A.costLabel(e.kwh) + "</span></a>";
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
    var lang = A.store.get("lang", "uz");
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
    } else if (name === "wallet") {
      showView("wallet");
      renderWallet();
    } else if (name === "profile") {
      showView("profile");
      renderProfile();
    } else {
      showView("map");
      if (selected) { selected = null; renderPins(); }
    }
  }
  window.addEventListener("hashchange", route);

  /* ---------- Map screen controls ---------- */
  $("sheet-toggle").addEventListener("click", function () {
    var open = $("view-map").classList.toggle("expanded");
    this.setAttribute("aria-expanded", String(open));
    this.setAttribute("aria-label", open ? "Show less" : "Show more stations");
    if (map) setTimeout(function () { map.invalidateSize(); }, 380);
  });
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
    if (!$("view-map").classList.contains("expanded")) $("sheet-toggle").click();
  });
  $("locate").addEventListener("click", function () {
    function useDefault() {
      if (map) map.flyTo([here.lat, here.lng], 13, { duration: 0.8 });
      A.toast("Location is off, so distances are from " + here.label);
    }
    if (!navigator.geolocation) { useDefault(); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      here = { lat: p.coords.latitude, lng: p.coords.longitude, label: "your location" };
      A.store.set("here", here);
      if (me) me.setLatLng([here.lat, here.lng]);
      if (map) map.flyTo([here.lat, here.lng], 13, { duration: 0.8 });
      renderList();
      A.toast("Showing chargers near you");
    }, useDefault, { timeout: 8000, maximumAge: 60000 });
  });

  /* ---------- Start ---------- */
  $("car-label").textContent = A.carLabel(car);
  renderList();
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
