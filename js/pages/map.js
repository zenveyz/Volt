/* Map page: station list, filters, search, real map (Leaflet), station details. */
(function () {
  "use strict";
  var A = window.APP, S = window.STATIONS, C = window.CONNECTORS;
  var car = A.car();
  var here = A.here();
  var favs = A.store.get("favs", []);
  var sent = {};                // stations this user reported during this visit
  var state = { sel: A.qs("station") || A.store.get("lastStation", null), open: true, avail: false, fast: false, q: "" };
  var map = null, markers = {}, me = null, shownId = null;

  var $ = function (id) { return document.getElementById(id); };
  var listEl = $("list"), countEl = $("count"), detailEl = $("detail");

  var ICON = {
    nav: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m3 11 18-8-8 18-2-8-8-2z"/></svg>',
    clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1D1D1F" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    photo: '<span class="stack" style="align-items:center;gap:6px"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#8E8E93" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/></svg>[Station photo]</span>'
  };
  function heart(on) {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (on ? "#E5484D" : "none") + '" stroke="' + (on ? "#E5484D" : "#1D1D1F") + '" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/></svg>';
  }
  function verifiedIcon(fresh) {
    return '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="' + (fresh ? "#15A05A" : "#A1A1A6") + '"/><path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function dist(st) { return A.distanceKm(here, st); }
  function types(st) {
    var seen = [];
    st.connectors.forEach(function (c) { var n = C[c.type].name; if (seen.indexOf(n) === -1) seen.push(n); });
    return seen.join(", ");
  }
  function visible() {
    return S.filter(function (st) {
      var s = A.status(st, car);
      if (s.kind === "none") return false;
      if (state.avail && s.kind !== "free") return false;
      if (state.fast && A.maxKw(st) < 100) return false;
      if (state.q && (st.name + " " + st.district + " " + A.t(st.name) + " " + A.t(st.district)).toLowerCase().indexOf(state.q) === -1) return false;
      return true;
    }).sort(function (a, b) { return dist(a) - dist(b); });
  }

  if (!state.sel || !S.some(function (s) { return s.id === state.sel; })) {
    var first = visible()[0];
    state.sel = first ? first.id : S[0].id;
  }

  /* ---------- List ---------- */
  function renderList() {
    var items = visible();
    var noFit = S.filter(function (st) { return A.status(st, car).kind === "none"; }).length;
    countEl.textContent = items.length + (items.length === 1 ? " station fits" : " stations fit") + " your car" +
      (noFit ? " · " + noFit + " other" + (noFit === 1 ? " doesn't" : "s don't") : "");
    if (!items.length) {
      listEl.innerHTML = '<div class="empty rise"><strong>No stations match</strong><span class="t-sub">Try another search or clear the filters.</span><button type="button" class="btn btn-dark sm" data-clear>Clear filters</button></div>';
      return;
    }
    listEl.innerHTML = items.map(function (st) {
      var s = A.status(st, car), col = A.colors[s.kind], on = state.open && st.id === state.sel;
      return '<button type="button" class="item' + (on ? " selected" : "") + '" data-id="' + st.id + '" aria-pressed="' + on + '">' +
        '<span class="tile ' + col.tile + '">' + A.icon.bolt(col.pin, 18) + "</span>" +
        '<span class="grow"><span class="t-title">' + A.esc(st.name) + '</span><span class="t-sub">' + A.km(dist(st)) + " km · " + A.maxKw(st) + " kW · " + types(st) + "</span>" +
          (s.warn ? '<span class="t-sub" style="color:var(--red);font-weight:500">Drivers report a problem</span>' : "") + "</span>" +
        '<span style="font-size:13px;font-weight:600;white-space:nowrap;color:' + col.text + '">' + s.label + "</span></button>";
    }).join("");
  }

  /* ---------- Details ---------- */
  function connRow(c) {
    var fits = car.conns.indexOf(c.type) !== -1;
    var pill = c.state === "free" ? '<span class="pill free">Free</span>' : c.state === "busy" ? '<span class="pill busy">In use</span>' : '<span class="pill off">Offline</span>';
    var sub, subColor = "var(--muted)";
    if (c.state === "off") sub = "Reported out of order";
    else if (c.state === "busy") sub = "Free in ~" + (c.eta || 30) + " min";
    else if (fits) { sub = "Fits your car"; subColor = "var(--green-text)"; }
    else sub = "Doesn't fit your car";
    return '<div class="row" style="padding:10px 0"><span style="flex:1;display:flex;flex-direction:column;gap:2px">' +
      '<span class="t-title" style="font-size:14px;color:' + (c.state === "off" ? "var(--muted)" : "inherit") + '">' + C[c.type].name + " · " + c.kw + " kW " + C[c.type].current + "</span>" +
      '<span style="font-size:12px;font-weight:500;color:' + subColor + '">' + sub + " · Bay " + c.bay + "</span></span>" + pill + "</div>";
  }

  function renderDetail() {
    if (!state.open) { detailEl.classList.add("hidden"); shownId = null; return; }
    detailEl.classList.remove("hidden");
    var st = A.stationById(state.sel), s = A.status(st, car), isFav = favs.indexOf(st.id) !== -1;
    var fresh = st.verifiedMin != null && st.verifiedMin <= 60 && st.lastReport !== "broken";
    var cta;
    if (s.cta === "charge") cta = '<a class="btn btn-dark lg block" href="charging.html?station=' + st.id + '">' + A.icon.bolt("#3DD68C", 16) + "Start charging · " + C[s.best.type].name + "</a>";
    else if (s.cta === "queue") cta = '<a class="btn btn-dark lg block" href="reserve.html?station=' + st.id + '&amp;mode=queue">Join the queue · ~' + s.eta + " min</a>";
    else if (s.cta === "offline") cta = '<button type="button" class="btn lg block" disabled>No working connectors</button>';
    else cta = '<a class="btn btn-soft lg block" href="add-car.html">No connector fits your car</a>';

    detailEl.innerHTML =
      '<div class="photo">' + ICON.photo + '<div class="actions">' +
        '<button type="button" class="icon-btn" data-act="fav" aria-pressed="' + isFav + '" aria-label="' + (isFav ? "Remove from favorites" : "Save to favorites") + '">' + heart(isFav) + "</button>" +
        '<button type="button" class="icon-btn" data-act="close" aria-label="Close station details">' + ICON.close + "</button></div></div>" +
      '<div class="stack" style="padding:22px;flex:1">' +
        '<div class="stack" style="gap:5px"><h2 class="title" style="font-size:24px">' + A.esc(st.name) + "</h2>" +
          '<div class="t-sub" style="font-size:14px">' + A.esc(st.address) + "</div>" +
          '<div class="row t-sub" style="gap:6px">' + verifiedIcon(fresh) + A.checkedText(st) + " · " + A.esc(st.hours) + "</div></div>" +
        (s.warn ? '<div class="warn-box">Drivers reported this station as broken ' + A.timeAgo(st.verifiedMin) + ". Check before you drive there.</div>" : "") +
        '<div class="info-row"><div><span class="eyebrow">Distance</span><strong>' + A.km(dist(st)) + ' km</strong></div><div><span class="eyebrow">Max power</span><strong>' + A.maxKw(st) + ' kW</strong></div><div><span class="eyebrow">Per kWh</span><strong>' + A.priceLabel() + "</strong></div></div>" +
        '<div><h3 class="h2" style="font-size:17px;margin-bottom:2px">Connectors</h3><div class="list">' + st.connectors.map(connRow).join("") + "</div></div>" +
        '<div class="tags">' + st.amenities.map(function (a) { return '<span class="tag">' + A.esc(a) + "</span>"; }).join("") + "</div>" +
        '<div class="stack sm" style="margin-top:auto">' +
          '<div class="row"><a class="btn btn-soft" style="flex:1" href="route.html?station=' + st.id + '">' + ICON.nav + "Navigate</a>" +
          (s.cta === "charge" ? '<a class="btn btn-soft" style="flex:1" href="reserve.html?station=' + st.id + '">' + ICON.clock + "Reserve 15 min</a>" : "") + "</div>" +
          cta +
          (sent[st.id]
            ? '<div class="report done">Thanks! Other drivers now see your report.</div>'
            : '<div class="report"><span class="t-sub">Is this station working right now?</span><div class="row" style="gap:6px">' +
              '<button type="button" class="chip" data-act="report" data-status="ok">Works</button>' +
              '<button type="button" class="chip" data-act="report" data-status="busy">Busy</button>' +
              '<button type="button" class="chip" data-act="report" data-status="broken">Broken</button></div></div>') +
        "</div></div>";

    if (shownId !== st.id) {               // replay the slide-in only when the station changes
      detailEl.classList.remove("rise", "d3");
      void detailEl.offsetWidth;
      detailEl.classList.add("rise");
      shownId = st.id;
    }
  }

  /* ---------- Map ---------- */
  function pinHTML(st, on) {
    var s = A.status(st, car), col = A.colors[s.kind];
    return '<div class="pin-wrap' + (on ? " sel" : "") + '"' + (s.kind === "none" ? ' style="opacity:.55"' : "") + ">" +
      (on ? '<span class="pin-ring" style="background:' + col.pin + '"></span><span class="pin-label">' + A.esc(st.short) + ' · <span style="color:' + col.text + '">' + s.label + "</span></span>" : "") +
      '<span class="pin" style="background:' + col.pin + '">' + A.icon.bolt("#fff", on ? 20 : 14) + "</span></div>";
  }
  function icon(st, on) {
    return L.divIcon({ className: "", html: pinHTML(st, on), iconSize: [48, 48], iconAnchor: [24, 24] });
  }
  function renderPins() {
    if (!map) return;
    S.forEach(function (st) {
      var on = state.open && st.id === state.sel;
      markers[st.id].setIcon(icon(st, on));
      markers[st.id].setZIndexOffset(on ? 1000 : 0);
    });
  }
  function resizeMap() { if (map) setTimeout(function () { map.invalidateSize(); }, 60); }

  function initMap() {
    if (!window.L) { $("map-fallback").classList.remove("hidden"); return; }
    map = L.map("map", { zoomControl: false, maxZoom: A.config.mapTiles.maxZoom }).setView([41.305, 69.27], 12);
    A.addTiles(map);
    S.forEach(function (st) {
      markers[st.id] = L.marker([st.lat, st.lng], { icon: icon(st, false), title: st.name, riseOnHover: true })
        .addTo(map)
        .on("click", function () { select(st.id, false); });
    });
    me = L.marker([here.lat, here.lng], {
      icon: L.divIcon({ className: "", html: '<div class="me"><i></i><i></i></div>', iconSize: [20, 20], iconAnchor: [10, 10] }),
      interactive: false, keyboard: false
    }).addTo(map);
    var pts = S.map(function (st) { return [st.lat, st.lng]; });
    pts.push([here.lat, here.lng]);
    map.fitBounds(pts, { padding: [50, 50] });
    renderPins();
  }

  /* ---------- Actions ---------- */
  function select(id, fly) {
    state.sel = id;
    state.open = true;
    A.store.set("lastStation", id);
    renderList();
    renderDetail();
    renderPins();
    resizeMap();
    if (map) {
      var st = A.stationById(id);
      if (fly) map.flyTo([st.lat, st.lng], Math.max(map.getZoom(), 13), { duration: 0.8 });
      else map.panTo([st.lat, st.lng]);
    }
  }

  listEl.addEventListener("click", function (e) {
    var row = e.target.closest("[data-id]");
    if (row) { select(row.dataset.id, true); return; }
    if (e.target.closest("[data-clear]")) {
      state.avail = state.fast = false;
      state.q = "";
      $("q").value = "";
      $("f-avail").setAttribute("aria-pressed", "false");
      $("f-fast").setAttribute("aria-pressed", "false");
      renderList();
    }
  });

  detailEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (!b) return;
    var id = state.sel, act = b.dataset.act;
    if (act === "close") {
      state.open = false;
      renderList(); renderDetail(); renderPins(); resizeMap();
    } else if (act === "fav") {
      var i = favs.indexOf(id);
      if (i === -1) { favs.push(id); A.toast("Saved to favorites"); } else { favs.splice(i, 1); A.toast("Removed from favorites"); }
      A.store.set("favs", favs);
      renderDetail();
    } else if (act === "report") {
      var buttons = detailEl.querySelectorAll('[data-act="report"]');
      buttons.forEach(function (x) { x.disabled = true; });
      A.report(id, b.dataset.status).then(function (ok) {
        if (ok) { sent[id] = true; renderList(); renderDetail(); renderPins(); }
        else buttons.forEach(function (x) { x.disabled = false; });
      });
    }
  });

  function toggle(btnId, key) {
    $(btnId).addEventListener("click", function () {
      state[key] = !state[key];
      this.setAttribute("aria-pressed", String(state[key]));
      renderList();
    });
  }
  toggle("f-avail", "avail");
  toggle("f-fast", "fast");

  $("q").addEventListener("input", function () {
    state.q = this.value.trim().toLowerCase();
    renderList();
  });

  $("zin").addEventListener("click", function () { if (map) map.zoomIn(); });
  $("zout").addEventListener("click", function () { if (map) map.zoomOut(); });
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
      renderList(); renderDetail();
      A.toast("Showing chargers near you");
    }, useDefault, { timeout: 8000, maximumAge: 60000 });
  });

  $("car-label").textContent = A.carLabel(car);
  renderList();
  renderDetail();
  initMap();

  // Every 30 seconds, pull other drivers' reports from the server.
  if (A.online) {
    setInterval(function () {
      A.refreshStations().then(function (ok) {
        if (ok) { renderList(); renderDetail(); renderPins(); }
      });
    }, 30000);
  }
})();
