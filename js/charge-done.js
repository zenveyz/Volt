/* ==========================================================
   "Charging complete" screen, shown when the battery is full
   (or "Charging stopped" when the driver ends the session earlier).
   The driver has APP.config.idleFreeMin free minutes to move the car,
   then every started minute costs APP.config.idleFeePerMin so'm.
   Used by charging.html and the mobile website (mobile/index.html).
     var screen = ChargeDone.open(hostElement, activeSession, { onMoved: function () {…} });
     screen.close();
   ========================================================== */
(function () {
  "use strict";
  var A = window.APP;

  function clock(secs) {
    secs = Math.max(0, Math.ceil(secs));
    return Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
  }
  function sparks() {
    var out = "";
    for (var i = 0; i < 12; i++) out += '<i class="cd-spark' + (i % 2 ? " s2" : "") + '" style="--a:' + (i * 30) + 'deg"></i>';
    return out;
  }

  function open(host, active, opts) {
    opts = opts || {};
    var cfg = A.config, fee = A.fmt(cfg.idleFeePerMin);
    var el = document.createElement("div");
    el.className = "cd";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "cd-title");
    el.innerHTML =
      '<div class="cd-card">' +
        '<div class="cd-badge" aria-hidden="true"><span class="cd-ripple"></span><span class="cd-ripple r2"></span>' + sparks() +
          '<svg viewBox="0 0 96 96"><circle class="cd-circle" cx="48" cy="48" r="44"/><path class="cd-tick" d="M29 49.5 42 62l25-27"/></svg>' +
        "</div>" +
        '<h2 id="cd-title">Charging complete</h2>' +
        '<p class="cd-sum" data-sum></p>' +
        '<p class="cd-text">Please move your car to free the bay for the next driver.</p>' +
        '<div class="cd-timer" data-timer>' +
          '<div class="cd-row"><span class="cd-label" data-label>Free time left</span><span class="cd-clock" data-clock>' + clock(cfg.idleFreeMin * 60) + "</span></div>" +
          '<div class="cd-bar"><i data-bar></i></div>' +
          '<p class="cd-note" data-note></p>' +
        "</div>" +
        '<button class="btn btn-dark lg block" type="button" data-moved>I\'ve moved my car</button>' +
        '<button class="cd-skip" type="button" data-skip>Skip to the end of the free time (demo)</button>' +
      "</div>";
    host.appendChild(el);
    var $ = function (name) { return el.querySelector("[data-" + name + "]"); };

    var c0 = A.chargeState(active);
    $("sum").textContent = c0.kwh.toFixed(1) + " kWh · " + c0.from + "% → " + c0.pct + "% · " + Math.max(1, Math.round(c0.secs / 60)) + " min";
    if (c0.stopped) el.querySelector("#cd-title").textContent = "Charging stopped";

    if (!active.told.done && !c0.stopped) {
      active.told.done = true;
      A.store.set("activeSession", active);
      A.toast("Charging complete. Telegram message sent (example)");
    }

    var mode = "";
    function render() {
      var c = A.chargeState(active);
      var next = c.over > 0 ? "fee" : c.freeLeft <= 120 ? "soon" : "free";
      if (next !== mode) {
        mode = next;
        $("timer").className = "cd-timer" + (mode === "free" ? "" : " is-" + mode);
        $("label").textContent = mode === "fee" ? "Idle fee" : "Free time left";
        $("skip").classList.toggle("hidden", mode === "fee");
        if (mode !== "fee") $("note").textContent = "First " + cfg.idleFreeMin + " minutes free, then " + fee + " so'm per minute";
        if (mode === "fee" && !active.told.fee) {
          active.told.fee = true;
          A.store.set("activeSession", active);
          A.toast("Free time is over. Idle fee: " + fee + " so'm per minute");
        }
      }
      if (mode === "fee") {
        $("clock").textContent = A.fmt(c.fee) + "\u00A0so'm";
        $("note").textContent = clock(c.over) + " over the free time · " + fee + " so'm every minute";
      } else {
        $("clock").textContent = clock(c.freeLeft);
        $("bar").style.width = (c.freeLeft / c.free * 100).toFixed(2) + "%";
      }
    }
    render();
    var timer = setInterval(render, 1000);

    $("moved").addEventListener("click", function () {
      clearInterval(timer);
      if (opts.onMoved) opts.onMoved();
    });
    // Demo only: jump to 5 seconds before the free time ends, to show the idle fee starting.
    $("skip").addEventListener("click", function () {
      active.doneAt = Date.now() - (cfg.idleFreeMin * 60 - 5) * 1000;
      A.store.set("activeSession", active);
      render();
    });
    setTimeout(function () { $("moved").focus({ preventScroll: true }); }, 400);

    return {
      close: function () { clearInterval(timer); if (el.parentNode) el.parentNode.removeChild(el); }
    };
  }

  window.ChargeDone = { open: open };
})();
