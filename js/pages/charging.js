/* Charging page: a demo session. "Start charging" opens this page and the battery fills to 100%
   like a time-lapse (APP.chargeState in js/app.js). Then the "Charging complete" screen counts down
   the free minutes before the idle fee (js/charge-done.js).
   Later this data comes from the charger (OCPP) through your backend. */
(function () {
  "use strict";
  var A = window.APP, C = window.CONNECTORS;
  var $ = function (id) { return document.getElementById(id); };
  var RING = 766.5;         // circumference of the progress ring
  var car = A.car();

  // A session already running continues; otherwise this station starts one now.
  var active = A.activeSession();
  var st = A.stationById(A.qs("station") || (active && active.stationId) || A.store.get("lastStation", "city"));
  if (!active || active.stationId !== st.id) {
    var s = A.status(st, car);
    active = A.newSession(st, s.best || st.connectors[0]);
  }
  var conn = { type: active.connType, kw: active.kw, bay: active.bay || 1 };

  // Static info
  $("station-name").textContent = st.name;
  $("back").href = "map.html?station=" + st.id;
  $("car-conn").textContent = car.brand + " " + car.model + " · " + C[conn.type].name + " " + conn.kw + " kW";
  $("connector").textContent = C[conn.type].name + " · Bay " + conn.bay;
  $("price").textContent = A.priceLabel();
  $("started").textContent = "Today, " + A.clock(active.startedAt);
  $("live").textContent = "Live · " + C[conn.type].name + " · Bay " + conn.bay;
  $("notify").checked = A.store.get("notify80", true);

  function set(id, text) { var el = $(id); if (el.textContent !== String(text)) el.textContent = text; }
  var shown = 0, done = null;
  function render() {
    var c = A.chargeState(active);
    shown = shown < c.pct ? Math.min(c.pct, shown + 2) : c.pct;     // the number counts up when the page opens
    var notify = A.store.get("notify80", true);
    set("pct", shown);
    $("ring").setAttribute("stroke-dasharray", (RING * shown / 100).toFixed(1) + " 767");
    set("pct-label", "Battery at " + shown + " percent");
    set("sub", c.stopped ? "Stopped at " + c.pct + "%" : c.done ? "Charged to 100%" : "100% in " + c.minsLeft + " min");
    $("sub").style.color = c.done ? "var(--green-text)" : "var(--muted)";
    set("energy", A.dec(c.kwh, 1));
    set("power", c.power);
    set("duration", Math.floor(c.secs / 60) + ":" + String(c.secs % 60).padStart(2, "0"));
    set("cost", A.costLabel(c.kwh));
    set("notify-sub", notify ? (c.pct >= 80 ? "Telegram message sent" : "Telegram message") : "Off");
    document.body.classList.toggle("is-filling", !c.done);
    if (c.pct >= 80 && notify && !active.told.n80) {
      active.told.n80 = true;
      A.store.set("activeSession", active);
      A.toast("Battery reached 80%. Telegram message sent (example)");
    }
    if (c.done && shown >= c.pct && !done) {
      done = ChargeDone.open(document.body, active, { onMoved: finish });
    }
  }
  function finish() {
    A.endSession(active);
    location.href = "receipt.html?done=1";
  }

  $("notify").addEventListener("change", function () {
    A.store.set("notify80", this.checked);
    render();
  });
  // Ending early stops the charger; the car still has to leave the bay (free minutes, then the idle fee).
  $("end").addEventListener("click", function () { A.stopSession(active); render(); });

  render();
  setInterval(render, 100);
})();
