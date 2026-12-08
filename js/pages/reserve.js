/* Reserve a connector for 15 minutes, or join the queue at a busy station.
   reserve.html?station=city            → 15-minute hold
   reserve.html?station=yunus&mode=queue → queue with a countdown to your turn */
(function () {
  "use strict";
  var A = window.APP, C = window.CONNECTORS;
  var $ = function (id) { return document.getElementById(id); };
  var car = A.car();
  var st = A.stationById(A.qs("station") || A.store.get("lastStation", "city"));
  var s = A.status(st, car);
  var queue = A.qs("mode") === "queue" || s.cta === "queue";
  var conn = s.best || st.connectors[0];
  var total = queue ? (s.eta || conn.eta || 20) * 60 : 15 * 60;
  var left = total, timer = null, ready = false;

  A.store.set("lastStation", st.id);
  $("back").href = "map.html?station=" + st.id;
  $("nav").href = "route.html?station=" + st.id;
  $("start").href = "charging.html?station=" + st.id;
  $("st-name").textContent = st.name;
  $("conn").textContent = C[conn.type].name + " · " + conn.kw + " kW · Bay " + conn.bay;
  var d = A.distanceKm(A.here(), st);
  $("dist").textContent = A.km(d) + " km · about " + Math.max(2, Math.round(d * 1.3 / 25 * 60)) + " min";

  if (queue) {
    $("title").textContent = "You're in the queue";
    $("lead").textContent = "We'll message you on Telegram when " + C[conn.type].name + " at " + st.name + " is free.";
    $("time-label").textContent = "until your turn";
    $("k4").textContent = "Your place";
    $("v4").textContent = "1st in line";
    $("cancel").textContent = "Leave the queue";
    $("start-text").textContent = "Waiting for your turn";
    $("start").classList.add("is-disabled");
    $("start").setAttribute("aria-disabled", "true");
  } else {
    $("lead").textContent = C[conn.type].name + " · Bay " + conn.bay + " at " + st.name + ". Arrive before the timer runs out.";
  }

  function render() {
    var m = Math.floor(left / 60), sec = left % 60;
    $("time").textContent = m + ":" + String(sec).padStart(2, "0");
    $("ring").setAttribute("stroke-dasharray", (553 * left / total).toFixed(1) + " 553");
  }

  function finish(title, text) {
    clearInterval(timer);
    $("end-title").textContent = title;
    $("end-text").textContent = text;
    $("active-view").classList.add("hidden");
    $("end-view").classList.remove("hidden");
  }

  function start() {
    left = total;
    ready = false;
    $("end-view").classList.add("hidden");
    $("active-view").classList.remove("hidden");
    render();
    clearInterval(timer);
    timer = setInterval(function () {
      left -= 1;
      if (left <= 0) {
        left = 0;
        render();
        clearInterval(timer);
        if (queue) {
          ready = true;
          $("title").textContent = "It's your turn!";
          $("time-label").textContent = "connector is free";
          $("start-text").textContent = "Start charging";
          $("start").classList.remove("is-disabled");
          $("start").removeAttribute("aria-disabled");
          A.toast("Your connector is free. Telegram message sent (example)");
        } else {
          finish("Reservation expired", "The 15 minutes ran out, so the connector is open to other drivers again.");
        }
        return;
      }
      render();
    }, 1000);
  }

  $("start").addEventListener("click", function (e) {
    if (queue && !ready) { e.preventDefault(); A.toast("We'll tell you as soon as it's your turn"); }
  });
  $("cancel").addEventListener("click", function () {
    finish(queue ? "You left the queue" : "Reservation cancelled",
      queue ? "No problem. Your place goes to the next driver." : "No fee was charged. The connector is free for other drivers again.");
  });
  $("again").addEventListener("click", start);

  start();
})();
