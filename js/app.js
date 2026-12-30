/* ==========================================================
   Shared code for every page: settings, header, language,
   toasts, saved data (localStorage) and small helpers.
   Plain script (no modules) so pages work when opened by
   double-click from your Desktop.
   ========================================================== */
(function () {
  "use strict";

  /* ---------- Settings you will want to change ---------- */
  var CONFIG = {
    brand: "Kosmic",       // Product name. Change it here and every page updates.
    pricePerKwh: 900,      // Price in so'm per kWh. null shows "[price]" and "[cost]" instead.
    telegramBot: "",       // Your bot username without @, e.g. "my_ev_bot". Empty = example only.
    requestsUrl: "https://dawn-wood-fbfd.kosmic-sv.workers.dev/",       // Address of cloudflare/requests-worker.js: sends station owners' requests to your Telegram. Empty = the forms send nothing and say so.
    contact: "",           // Shown in the privacy policy, e.g. "@my_support" or an email. Empty = no contact section.
    defaultHere: { lat: 41.3111, lng: 69.2797, label: "Amir Temur Square" }, // used until the user shares location
    defaultCar: { brand: "BYD", model: "Song Plus", conns: ["gbt", "type2"] },
    idleFreeMin: 10,       // After charging the bay is free for this many minutes…
    idleFeePerMin: 5000,   // …then each started minute costs this many so'm until the car leaves.
    rewardMinKwh: 20,      // A charge this big or bigger earns one charge for rewards (js/rewards.js).
    // Map style. Fine for a prototype; for launch get your own key from a provider
    // such as MapTiler or Stadia Maps and put their tile URL here.
    mapTiles: {
      base: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      maxZoom: 16,
      attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors"
    }
  };

  // Adds the map style above to a Leaflet map.
  function addTiles(map) {
    var t = CONFIG.mapTiles;
    L.tileLayer(t.base, { maxZoom: t.maxZoom, attribution: t.attribution }).addTo(map);
    if (t.labels) L.tileLayer(t.labels, { maxZoom: t.maxZoom, pane: "overlayPane" }).addTo(map);
  }

  /* ---------- Saved data (only in this browser) ---------- */
  var PREFIX = "evweb:";
  var store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(PREFIX + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* storage blocked: keep going */ }
    }
  };

  /* ---------- Icons ---------- */
  var icon = {
    bolt: function (color, size) {
      size = size || 18;
      return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" fill="' + (color || "#15A05A") + '"/></svg>';
    },
    check: function (size, cls) {
      return '<svg width="' + (size || 14) + '" height="' + (size || 14) + '" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path ' + (cls ? 'class="' + cls + '" ' : "") + 'd="m6 12.5 4 4 8-9"/></svg>';
    },
    chevron: '<svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    back: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>',
    person: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>'
  };

  /* ---------- Helpers ---------- */
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmt(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  }
  function qs(name) {
    try { return new URLSearchParams(location.search).get(name); } catch (e) { return null; }
  }
  function distanceKm(a, b) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function km(n) { return n < 10 ? n.toFixed(1) : String(Math.round(n)); }
  function timeAgo(min) {
    if (min < 1) return "just now";
    if (min < 60) return min + " min ago";
    var h = Math.round(min / 60);
    return h + (h === 1 ? " hour ago" : " hours ago");
  }

  function here() { return store.get("here", null) || CONFIG.defaultHere; }
  function car() {
    var saved = store.get("car", null);
    return saved && saved.conns && saved.conns.length ? saved : CONFIG.defaultCar;
  }
  function carLabel(c) {
    c = c || car();
    return c.brand + " " + c.model + " · " + c.conns.map(function (t) { return window.CONNECTORS[t].name; }).join(", ");
  }
  function stationById(id) {
    var list = window.STATIONS || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }
  function maxKw(st) { return Math.max.apply(null, st.connectors.map(function (c) { return c.kw; })); }
  function priceLabel() { return CONFIG.pricePerKwh ? fmt(CONFIG.pricePerKwh) : "[price]"; }
  function costLabel(kwh) { return CONFIG.pricePerKwh ? fmt(kwh * CONFIG.pricePerKwh) : "[cost]"; }
  // What a finished session cost: the energy plus any idle fee. null while there is no price.
  function sessionCost(e) { return CONFIG.pricePerKwh ? Math.round(e.kwh * CONFIG.pricePerKwh) + (e.idleFee || 0) : null; }
  function sessionCostLabel(e) { var c = sessionCost(e); return c === null ? "[cost]" : fmt(c); }

  /* ---------- Demo charging session (charging.html and the mobile website) ----------
     Like a time-lapse: the battery fills from 30% to 100% in 14 seconds and each real second shows
     as 2.5 minutes. After that the real clock runs: CONFIG.idleFreeMin free minutes, then the idle fee.
     Later all of this comes from the charger (OCPP) through your backend. */
  var DEMO = { from: 30, pctPerSec: 5, lapse: 150, kwhPerPct: 0.75 };
  var FILL_SECS = (100 - DEMO.from) / DEMO.pctPerSec;
  function newSession(st, conn) {
    var active = { stationId: st.id, connType: conn.type, bay: conn.bay || null, kw: conn.kw, startedAt: Date.now(), told: {} };
    store.set("activeSession", active);
    store.set("lastStation", st.id);
    return active;
  }
  function chargeState(active, now) {
    now = now || Date.now();
    // "End session" before 100% stops the battery where it is and the free minutes start right then.
    var until = active.stoppedAt ? Math.min(now, active.stoppedAt) : now;
    var real = Math.max(0, (until - active.startedAt) / 1000);
    var pct = Math.min(100, Math.floor(DEMO.from + real * DEMO.pctPerSec));
    var full = active.startedAt + FILL_SECS * 1000;
    var doneAt = active.doneAt || (active.stoppedAt ? Math.min(active.stoppedAt, full) : full);
    var done = !!active.stoppedAt || pct >= 100;
    var idle = done ? Math.max(0, (now - doneAt) / 1000) : 0;
    var free = CONFIG.idleFreeMin * 60, over = Math.max(0, idle - free);
    var feeMins = Math.ceil(over / 60);
    var power = done ? 0 : Math.round(active.kw * 0.8 * (pct < 80 ? 1 : 1 - (pct - 80) / 25)) + (Math.floor(real) % 3) - 1;
    return {
      from: DEMO.from, pct: pct, done: done, doneAt: doneAt, stopped: done && pct < 100,
      kwh: (pct - DEMO.from) * DEMO.kwhPerPct,
      secs: Math.round(Math.min(real, FILL_SECS) * DEMO.lapse),                     // shown duration
      minsLeft: Math.max(1, Math.ceil((100 - pct) / DEMO.pctPerSec * DEMO.lapse / 60)),
      power: Math.max(0, power),
      idle: idle, free: free, freeLeft: Math.max(0, free - idle), over: over,
      feeMins: feeMins, fee: feeMins * CONFIG.idleFeePerMin
    };
  }
  // Minutes (as the demo shows them) until the battery reaches `target` %; 0 once it is there.
  function minsTo(active, target) {
    var c = chargeState(active);
    return c.pct >= target ? 0 : Math.max(1, Math.ceil((target - c.pct) / DEMO.pctPerSec * DEMO.lapse / 60));
  }
  // The session in progress. One left over from long ago (an hour after its free time ended) is dropped.
  function activeSession() {
    var active = store.get("activeSession", null);
    if (!active || !active.startedAt) return null;
    if (typeof active.told !== "object" || !active.told) active.told = {};
    var c = chargeState(active);
    if (c.done && c.over > 3600) { store.set("activeSession", null); return null; }
    return active;
  }
  // "End session": the charger stops now. The car still has to leave the bay, so the free time starts.
  function stopSession(active) {
    if (!active.stoppedAt && !chargeState(active).done) {
      active.stoppedAt = Date.now();
      store.set("activeSession", active);
    }
    return active;
  }
  // Ends it: the receipt gets the energy, the shown duration and any idle fee.
  function endSession(active) {
    var c = chargeState(active), now = Date.now();
    var session = {
      type: "session", stationId: active.stationId, connType: active.connType, bay: active.bay || 1,
      kwh: Math.round(c.kwh * 10) / 10, secs: Math.max(1, c.secs), from: c.from, to: c.pct,
      idleFee: c.fee, idleMins: c.feeMins,
      startedAt: now - Math.max(1, c.secs) * 1000, at: now
    };
    var total = sessionCost(session);
    if (total) addBalance(-total);                    // paid from the wallet when the session ends
    if (session.kwh >= CONFIG.rewardMinKwh) {         // counts toward rewards (js/rewards.js)
      session.stamp = true;
      store.set("rewardEarned", store.get("rewardEarned", 0) + 1);
    }
    store.set("lastSession", session);
    addActivity(session);
    store.set("activeSession", null);
    return session;
  }

  // Works out what a station means for the user's car.
  // warn = a driver reported it broken in the last 3 hours.
  function status(st, c) {
    var s = baseStatus(st, c);
    s.warn = st.lastReport === "broken" && st.verifiedMin != null && st.verifiedMin <= 180;
    return s;
  }
  // "Checked 6 min ago by 3 drivers" / "Not checked by drivers yet"
  function checkedText(st) {
    if (st.verifiedMin == null) return "Not checked by drivers yet";
    var n = Math.max(1, st.verifiedBy || 0);
    return "Checked " + timeAgo(st.verifiedMin) + " by " + n + (n === 1 ? " driver" : " drivers");
  }
  function baseStatus(st, c) {
    c = c || car();
    var fit = st.connectors.filter(function (x) { return c.conns.indexOf(x.type) !== -1; });
    var free = fit.filter(function (x) { return x.state === "free"; });
    var busy = fit.filter(function (x) { return x.state === "busy"; });
    if (!fit.length) return { kind: "none", label: "Doesn't fit your car", cta: "none", fit: fit, free: free, busy: busy };
    if (free.length) {
      free.sort(function (a, b) { return b.kw - a.kw; });
      return { kind: "free", label: free.length + " free", cta: "charge", fit: fit, free: free, busy: busy, best: free[0] };
    }
    if (busy.length) {
      var eta = Math.min.apply(null, busy.map(function (x) { return x.eta || 30; }));
      return { kind: "busy", label: "Queue ~" + eta + " min", cta: "queue", eta: eta, fit: fit, free: free, busy: busy, best: busy[0] };
    }
    return { kind: "off", label: "Offline", cta: "offline", fit: fit, free: free, busy: busy };
  }
  var COLORS = {
    free: { pin: "#15A05A", text: "#06733E", tile: "green" },
    busy: { pin: "#F2A33A", text: "#9A5600", tile: "amber" },
    off:  { pin: "#A1A1A6", text: "#6E6E73", tile: "grey" },
    none: { pin: "#C7C7CC", text: "#6E6E73", tile: "grey" }
  };

  /* ---------- Wallet & activity (demo, stored in this browser) ---------- */
  function balance() { return store.get("balance", 0); }
  function addBalance(amount) { store.set("balance", balance() + amount); }
  function activity() { return store.get("activity", []); }
  function addActivity(entry) {
    var list = activity();
    entry.at = entry.at || Date.now();
    list.unshift(entry);
    store.set("activity", list.slice(0, 30));
  }
  // Dates and times in the chosen language (js/i18n.js); "Today" and "Yesterday" are translated there.
  var LOCALE = window.I18N ? I18N.locale : [];
  function dec(n, digits) { return Number(n).toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false }); }
  function clock(ts) { return new Date(ts).toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" }); }
  // "21 Dec", "21 дек.", "21-dekabr". Browsers have no short Uzbek month names (they print "M12"), so those are spelled out here.
  var UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
  function dayMonth(ts) {
    var d = new Date(ts);
    if (lang() === "uz") return d.getDate() + "-" + UZ_MONTHS[d.getMonth()];
    return d.toLocaleDateString(LOCALE, { day: "numeric", month: "short" });
  }
  function when(ts) {
    var d = new Date(ts), now = new Date();
    var time = clock(ts);
    if (d.toDateString() === now.toDateString()) return "Today, " + time;
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday, " + time;
    return dayMonth(ts) + ", " + time;
  }

  /* ---------- Server (when the site runs on node server.js) ---------- */
  // true only when the stations came from our Node server (it sets VOLT_SERVER in /js/data.js).
  // On GitHub Pages or a double-clicked file there is no server, so reports stay in this browser.
  var online = !!window.VOLT_SERVER;
  // Anonymous id for this browser, so one driver can't report the same station again and again.
  function clientId() {
    var id = store.get("client", null);
    if (!id) {
      id = window.crypto && crypto.randomUUID ? crypto.randomUUID()
        : "c-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
      store.set("client", id);
    }
    return id;
  }
  function api(path, options) {
    return fetch(path, options).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) throw new Error(body.error || "Server error " + res.status);
        return body;
      });
    });
  }
  // A station owner's request → the Worker in cloudflare/ → Telegram. Rejects when it wasn't delivered.
  function sendRequest(data) {
    if (!CONFIG.requestsUrl) return Promise.reject(new Error("not-connected"));
    var stop = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (stop) stop.abort(); }, 15000);
    return fetch(CONFIG.requestsUrl, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), signal: stop ? stop.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error(res.status === 429 ? "too-many" : "failed");
      return true;
    }, function () { clearTimeout(timer); throw new Error("failed"); });
  }
  function requestError(err) {
    return err && err.message === "not-connected" ? "Requests aren't open yet. Nothing was sent."
      : err && err.message === "too-many" ? "Too many requests. Try again in an hour."
      : "Couldn't send the request. Check your connection and try again.";
  }
  function mergeStation(fresh) {
    var list = window.STATIONS || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === fresh.id) { Object.assign(list[i], fresh); return list[i]; }
    }
    list.push(fresh);
    return fresh;
  }
  // Pulls the latest statuses (other drivers' reports) from the server.
  function refreshStations() {
    if (!online) return Promise.resolve(false);
    return api("/api/stations").then(function (body) {
      (body.stations || []).forEach(mergeStation);
      return true;
    }).catch(function () { return false; });
  }
  var REPORT_TEXT = { ok: "working", busy: "busy", broken: "broken" };
  // Sends "working / busy / broken" for a station. Resolves true when it was saved.
  function report(stationId, value) {
    function thanks() {
      store.set("reports", store.get("reports", 0) + 1);
      toast(online
        ? "Thanks! Marked as " + REPORT_TEXT[value] + ". Other drivers will see it."
        : "Thanks! Marked as " + REPORT_TEXT[value] + " (saved on this device only in the demo).");
    }
    if (!online) {                       // opened without the server: keep it in this browser only
      var st = stationById(stationId);
      st.verifiedMin = 0;
      st.verifiedBy = (st.verifiedBy || 0) + 1;
      st.lastReport = value;
      thanks();
      return Promise.resolve(true);
    }
    return api("/api/stations/" + encodeURIComponent(stationId) + "/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: value, client: clientId() })
    }).then(function (body) {
      if (body.station) mergeStation(body.station);
      thanks();
      return true;
    }).catch(function (err) {
      toast(err.message === "Failed to fetch" ? "Couldn't reach the server. Check your connection." : err.message);
      return false;
    });
  }

  // Charges for rewards the driver can still swap for coupons (js/rewards.js spends them).
  function rewardCharges() { return Math.max(0, store.get("rewardEarned", 0) - store.get("rewardSpent", 0)); }

  /* ---------- QR codes (qrcode-generator from cdnjs must be on the page) ---------- */
  function qrSvg(text) {
    if (!window.qrcode) return '<span class="t-sub">The QR code didn\'t load.</span>';
    var code = window.qrcode(0, "M");
    code.addData(text);
    code.make();
    var n = code.getModuleCount(), d = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (code.isDark(r, c)) d += "M" + c + " " + r + "h1v1h-1z";
    var size = n + 8;                                     // 4 light modules around the code, as scanners expect
    return '<svg viewBox="-4 -4 ' + size + " " + size + '" shape-rendering="crispEdges" role="img" aria-label="QR code">' +
      '<rect x="-4" y="-4" width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }

  /* ---------- Toasts ---------- */
  var toastBox = null;
  function toast(text) {
    if (!toastBox) {
      toastBox = document.createElement("div");
      toastBox.className = "toasts";
      toastBox.setAttribute("role", "status");
      toastBox.setAttribute("aria-live", "polite");
      document.body.appendChild(toastBox);
    }
    var el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = '<span class="ok">' + icon.check(12) + "</span><span></span>";
    el.lastChild.textContent = text;
    toastBox.appendChild(el);
    setTimeout(function () {
      el.classList.add("out");
      setTimeout(function () { el.remove(); }, 320);
    }, 2800);
  }

  /* ---------- Header ---------- */
  var LANGS = [["uz", "UZ", "Oʻzbekcha"], ["ru", "RU", "Русский"], ["en", "EN", "English"]];
  function lang() { return window.I18N ? I18N.lang : store.get("lang", "uz"); }
  function langSwitch() {
    var current = lang();
    return '<div class="seg" role="radiogroup" aria-label="Language" data-lang-switch translate="no">' +
      LANGS.map(function (l) {
        return '<button type="button" role="radio" data-lang="' + l[0] + '" aria-checked="' + (l[0] === current) + '" title="' + l[2] + '">' + l[1] + "</button>";
      }).join("") + "</div>";
  }
  function headerHTML(kind, active) {
    var logo = '<a class="logo" href="index.html"><span class="logo-mark">' + icon.bolt("#FFFFFF", 18) + '</span><span data-brand></span></a>';
    var nav, end;
    if (kind === "site") {
      nav = '<nav class="nav" aria-label="Main">' +
        '<a href="map.html">Map</a>' +
        '<a href="drivers.html">For drivers</a>' +
        '<a href="bonus.html">Rewards</a>' +
        '<a href="partner.html"' + (active === "partner" ? ' aria-current="page"' : "") + ">For partners</a></nav>";
      end = '<div class="header-end">' + langSwitch() + '<a class="btn btn-dark sm" href="mobile/">Open the app</a></div>';
    } else {
      var links = [["map", "map.html", "Map"], ["charging", "charging.html", "Charging"], ["account", "account.html", "Wallet &amp; account"]];
      nav = '<nav class="nav" aria-label="Main">' + links.map(function (l) {
        return '<a href="' + l[1] + '"' + (active === l[0] ? ' aria-current="page"' : "") + ">" + l[2] + "</a>";
      }).join("") + "</nav>";
      end = '<div class="header-end">' + langSwitch() + '<a class="avatar" href="account.html" aria-label="Your account">' + icon.person + "</a></div>";
    }
    return '<header class="app-header' + (kind === "site" ? " site" : "") + '"><div class="inner">' + logo + nav + end + "</div></header>";
  }

  function wireLanguage(root) {
    root.querySelectorAll("[data-lang-switch] button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.querySelectorAll("[data-lang-switch] button").forEach(function (b) {
          b.setAttribute("aria-checked", String(b.dataset.lang === btn.dataset.lang));
        });
        if (window.I18N) I18N.set(btn.dataset.lang);   // saves it and reloads the page in that language
        else store.set("lang", btn.dataset.lang);
      });
    });
  }

  function init() {
    document.querySelectorAll("[data-header]").forEach(function (slot) {
      slot.outerHTML = headerHTML(slot.dataset.header, slot.dataset.active);
    });
    document.querySelectorAll("[data-brand]").forEach(function (el) { el.textContent = CONFIG.brand; });
    if (document.title.indexOf(CONFIG.brand) === -1) document.title = document.title ? document.title + " · " + CONFIG.brand : CONFIG.brand;
    wireLanguage(document);
    wireHistoryBack();
    wireMobileReturn();
    mobileHint();
  }

  /* <a data-history href="fallback.html">: go back to the page you came from (the mobile site's tab,
     the landing page...). Opened straight from a link elsewhere, it follows its href instead. */
  function wireHistoryBack() {
    document.querySelectorAll("a[data-history]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        var ref = document.referrer, same = false;
        try { same = !!ref && new URL(ref).origin === location.origin; } catch (x) { same = false; }
        if (!same || history.length < 2) return;
        e.preventDefault();
        history.back();
      });
    });
  }

  /* ---------- Back to the mobile website ----------
     Some buttons of the mobile website (join the queue, reserve, receipt, top up, add a car, help…)
     open pages of the full website. While the visitor came from the mobile website, links on those
     pages that lead to the map, charging or account screens take them back to the same screen of the
     mobile website instead. Opening the landing page (the "Full website" link) switches this off. */
  var VIA_MOBILE = PREFIX + "viaMobile";                // sessionStorage: this browser tab only
  function viaMobile(on) {
    try {
      if (on === undefined) return sessionStorage.getItem(VIA_MOBILE) === "1";
      if (on) sessionStorage.setItem(VIA_MOBILE, "1"); else sessionStorage.removeItem(VIA_MOBILE);
    } catch (e) { /* storage blocked: links stay as they are */ }
    return false;
  }
  function dirOf(path) { return path.slice(0, path.lastIndexOf("/") + 1); }
  // A full-website link → the same place on the mobile website, or null to leave the link alone.
  function mobileTarget(href) {
    var u;
    try { u = new URL(href, location.href); } catch (e) { return null; }
    var dir = dirOf(location.pathname);
    if (u.origin !== location.origin || dirOf(u.pathname) !== dir) return null;
    var file = u.pathname.slice(dir.length) || "index.html";
    var page = location.pathname.slice(dir.length);
    var st = u.searchParams.get("station");
    var hash =
      file === "map.html" ? (st ? "#station/" + st : "#map") :
      file === "charging.html" ? (st ? "#charging/" + st : "#charging") :
      file === "account.html" ? (/^(topup|receipt)\.html$/.test(page) ? "#wallet" : "#profile") :
      file === "index.html" && !u.hash ? "#map" :      // logo, "Back to home"; Features etc. still open the landing page
      null;
    return hash ? dir + "mobile/" + hash : null;
  }
  function wireMobileReturn() {
    if (document.body.hasAttribute("data-mobile")) { viaMobile(true); return; }
    if (document.body.hasAttribute("data-landing")) { viaMobile(false); return; }
    if (!viaMobile()) return;
    document.addEventListener("click", function (e) {   // after the page's own handlers
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      var to = mobileTarget(a.getAttribute("href"));
      if (to) { e.preventDefault(); location.href = to; }
    });
  }

  // On a phone, offer the mobile website (once, until closed). Not to someone who just came from it.
  function mobileHint() {
    if (document.body.hasAttribute("data-mobile") || viaMobile() || window.innerWidth >= 700 || store.get("hideMobileHint", false)) return;
    var header = document.querySelector(".app-header");
    if (!header) return;
    var bar = document.createElement("div");
    bar.className = "mobile-hint";
    bar.innerHTML = '<span><strong data-brand></strong> has a mobile version</span><a class="btn btn-dark sm" href="mobile/">Open</a>' +
      '<button type="button" aria-label="Close">×</button>';
    bar.querySelector("[data-brand]").textContent = CONFIG.brand;
    bar.querySelector("button").addEventListener("click", function () {
      store.set("hideMobileHint", true);
      bar.remove();
    });
    header.insertAdjacentElement("afterend", bar);
  }

  window.APP = {
    config: CONFIG, store: store, icon: icon, esc: esc, fmt: fmt, qs: qs, km: km, timeAgo: timeAgo,
    distanceKm: distanceKm, here: here, car: car, carLabel: carLabel, stationById: stationById,
    maxKw: maxKw, status: status, colors: COLORS, priceLabel: priceLabel, costLabel: costLabel, sessionCost: sessionCost, sessionCostLabel: sessionCostLabel,
    balance: balance, addBalance: addBalance, activity: activity, addActivity: addActivity, when: when, clock: clock, dec: dec, dayMonth: dayMonth,
    lang: lang, t: function (text) { return window.I18N ? I18N.t(text) : text; },
    newSession: newSession, chargeState: chargeState, minsTo: minsTo, activeSession: activeSession, stopSession: stopSession, endSession: endSession,
    toast: toast, addTiles: addTiles, checkedText: checkedText, rewardCharges: rewardCharges, qrSvg: qrSvg,
    sendRequest: sendRequest, requestError: requestError,
    online: online, api: api, report: report, refreshStations: refreshStations, clientId: clientId
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
