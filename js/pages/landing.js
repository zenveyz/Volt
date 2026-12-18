/* Landing page: "Add to home screen" and the footer year. */
(function () {
  "use strict";
  var A = window.APP;
  var deferred = null;

  // Chrome / Edge fire this when the site can be installed (needs https or localhost).
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
  });

  var btn = document.getElementById("install");
  if (btn) {
    btn.addEventListener("click", function () {
      if (deferred) {
        deferred.prompt();
        deferred = null;
        return;
      }
      A.toast("Open your browser menu and choose “Add to Home Screen” or “Install app”");
    });
  }

  // "3 stations free now": stations with at least one free connector (example data in js/data.js).
  var freeEl = document.getElementById("free-now");
  if (freeEl && window.STATIONS) {
    var n = STATIONS.filter(function (st) {
      return st.connectors.some(function (c) { return c.state === "free"; });
    }).length;
    if (n) freeEl.textContent = n === 1 ? "1 station free now" : n + " stations free now";
  }

  // Rewards: the treats from js/rewards.js as line drawings, without the example venue names.
  var rw = document.getElementById("rw-cards");
  if (rw && window.Rewards) {
    rw.innerHTML = Rewards.partners.map(function (p) {
      return '<div class="feature rw-card"><span class="tile grey" style="width:48px;height:48px;border-radius:14px">' + Rewards.icon(p, 24) + "</span>" +
        "<h3>" + p.reward + "</h3><p>" + p.cost + " charges</p></div>";
    }).join("");
  }

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
