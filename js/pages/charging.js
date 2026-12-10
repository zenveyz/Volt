/* Charging page: a live demo session that counts up to 80%.
   Later this data comes from the charger (OCPP) through your backend. */
(function () {
  "use strict";
  var A = window.APP, C = window.CONNECTORS;
  var car = A.car();
  var st = A.stationById(A.qs("station") || A.store.get("lastStation", "city"));
  var s = A.status(st, car);
  var conn = s.best || st.connectors[0];

  var START_PCT = 30;       // demo: battery level when the session started
  var KWH_PER_PCT = 0.75;   // demo: about a 75 kWh battery
  var RING = 766.5;         // circumference of the progress ring

  var state = { pct: 68, shown: 0, secs: 1122, notify: A.store.get("notify80", true), told: false };
  var $ = function (id) { return document.getElementById(id); };
  var startedAt = Date.now() - state.secs * 1000;

  // Static info
  A.store.set("lastStation", st.id);
  $("station-name").textContent = st.name;
  $("back").href = "map.html?station=" + st.id;
  $("car-conn").textContent = car.brand + " " + car.model + " · " + C[conn.type].name + " " + conn.kw + " kW";
  $("connector").textContent = C[conn.type].name + " · Bay " + conn.bay;
  $("price").textContent = A.priceLabel();
  $("started").textContent = "Today, " + new Date(startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("live").textContent = "Live · " + C[conn.type].name + " · Bay " + conn.bay;
  $("notify").checked = state.notify;

  function render() {
    var kwh = (state.pct - START_PCT) * KWH_PER_PCT;
    var left = Math.max(0, Math.round((80 - state.pct) * 0.75));
    var done = state.pct >= 80;
    $("pct").textContent = state.shown;
    $("ring").setAttribute("stroke-dasharray", (RING * state.shown / 100).toFixed(1) + " 767");
    $("pct-label").textContent = "Battery at " + state.shown + " percent";
    $("sub").textContent = done ? "Reached 80%" : "80% in " + left + " min";
    $("sub").style.color = done ? "var(--green-text)" : "var(--muted)";
    $("energy").textContent = kwh.toFixed(1);
    $("power").textContent = done ? 22 : [96, 95, 97, 96, 94, 96][state.secs % 6];
    $("duration").textContent = Math.floor(state.secs / 60) + ":" + String(state.secs % 60).padStart(2, "0");
    $("cost").textContent = A.costLabel(kwh);
    $("notify-sub").textContent = state.notify ? (done ? "Telegram message sent" : "Telegram message") : "Off";
  }

  // Count the ring up from 0 when the page opens
  var up = setInterval(function () {
    if (state.shown >= state.pct) { clearInterval(up); up = null; return; }
    state.shown += 1;
    render();
  }, 16);

  // Live tick: +1 second, +1% every 5 seconds until 80%
  setInterval(function () {
    state.secs += 1;
    if (state.pct < 80 && state.secs % 5 === 0) {
      state.pct += 1;
      if (!up) state.shown = state.pct;
      if (state.pct >= 80 && state.notify && !state.told) {
        state.told = true;
        A.toast("Battery reached 80%. Telegram message sent (example)");
      }
    }
    render();
  }, 1000);

  $("notify").addEventListener("change", function () {
    state.notify = this.checked;
    A.store.set("notify80", state.notify);
    render();
  });

  $("end").addEventListener("click", function () {
    var kwh = Math.round((state.pct - START_PCT) * KWH_PER_PCT * 10) / 10;
    var session = {
      type: "session", stationId: st.id, connType: conn.type, bay: conn.bay,
      kwh: kwh, secs: state.secs, from: START_PCT, to: state.pct, startedAt: startedAt, at: Date.now()
    };
    A.store.set("lastSession", session);
    A.addActivity(session);
    location.href = "receipt.html?done=1";
  });

  render();
})();
