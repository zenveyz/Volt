/* Wallet & account: shows what is saved in this browser. */
(function () {
  "use strict";
  var A = window.APP, C = window.CONNECTORS;
  var $ = function (id) { return document.getElementById(id); };
  var car = A.car();

  $("balance").textContent = A.fmt(A.balance());
  $("method").textContent = A.store.get("method", "Payme");
  $("car-name").textContent = car.brand + " " + car.model;
  $("car-conns").textContent = car.conns.map(function (t) { return C[t].name; }).join(" · ");
  $("fav-count").textContent = A.store.get("favs", []).length;

  var alerts = A.store.get("alerts", { n80: true, resv: true, fav: true, low: true, news: false });
  var on = Object.keys(alerts).filter(function (k) { return alerts[k]; }).length;
  $("alerts-count").textContent = on + " on";

  var reports = A.store.get("reports", 0);
  $("reports-label").textContent = Math.min(reports, 10) + " of 10 checks";
  $("reports-bar").style.width = Math.min(reports / 10, 1) * 100 + "%";

  var list = A.activity();
  var box = $("activity");
  if (!list.length) {
    box.innerHTML = '<div class="empty" style="margin:8px 0">' +
      '<strong>No activity yet</strong>' +
      '<span class="t-sub">Top-ups and charging sessions will show up here.</span>' +
      '<div class="row wrap" style="justify-content:center"><a class="btn btn-dark sm" href="map.html">Find a charger</a><a class="btn btn-soft sm" href="topup.html">Top up</a></div></div>';
    return;
  }
  box.innerHTML = list.slice(0, 8).map(function (e, i) {
    if (e.type === "topup") {
      return '<a class="item" href="topup.html">' +
        '<span class="tile round grey"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1D1D1F" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span>' +
        '<span class="grow"><span class="t-title">Top-up · ' + A.esc(e.method) + '</span><span class="t-sub">' + A.when(e.at) + "</span></span>" +
        '<span class="t-title green">+' + A.fmt(e.amount) + "</span></a>";
    }
    var st = A.stationById(e.stationId);
    return '<a class="item" href="receipt.html?i=' + i + '">' +
      '<span class="tile round green">' + A.icon.bolt("#15A05A", 18) + "</span>" +
      '<span class="grow"><span class="t-title">' + A.esc(st.name) + '</span><span class="t-sub">' + A.when(e.at) + " · " + e.kwh.toFixed(1) + " kWh</span></span>" +
      '<span class="t-title">−' + A.sessionCostLabel(e) + "</span></a>";
  }).join("");
})();
