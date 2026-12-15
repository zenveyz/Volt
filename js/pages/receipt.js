/* Receipt for a charging session.
   receipt.html        → your last session (or an example if you haven't charged yet)
   receipt.html?done=1 → the same, straight after "End session": Back goes to the map
   receipt.html?i=3    → a session from your activity list
   Opened any other way (the wallet, the account page) Back goes to the wallet. */
(function () {
  "use strict";
  var A = window.APP, C = window.CONNECTORS;
  var $ = function (id) { return document.getElementById(id); };

  var all = A.activity();
  var idx = A.qs("i");
  var session = idx !== null && all[Number(idx)] && all[Number(idx)].type === "session" ? all[Number(idx)] : A.store.get("lastSession", null);
  var demo = !session;
  if (demo) {
    var now = Date.now();
    session = { stationId: "city", connType: "gbt", bay: 2, kwh: 35.6, secs: 1635, from: 68, to: 80, startedAt: now - 1635000, at: now };
  }

  if (A.qs("done") === null) {                          // came from the wallet, not from a charge that just ended
    $("back").href = $("done").href = "account.html";
    $("back-label").textContent = "Wallet";
    $("done").textContent = "Back to wallet";
  }

  var st = A.stationById(session.stationId);
  var time = A.clock;

  $("headline").textContent = st.name + " · " + C[session.connType].name + " · Bay " + session.bay + " · " + A.when(session.at).split(",")[0];
  if (demo) $("demo-badge").classList.remove("hidden");
  $("r-kwh").textContent = A.dec(session.kwh, 1);
  $("r-time").textContent = Math.floor(session.secs / 60) + ":" + String(session.secs % 60).padStart(2, "0");
  $("r-battery").textContent = session.from + "% → " + session.to + "%";
  // The idle fee (after the free minutes at the bay) is added to the energy.
  var idleFee = session.idleFee || 0;
  $("r-cost").textContent = A.sessionCostLabel(session);
  if (idleFee) {
    $("r-idle-row").classList.remove("hidden");
    $("r-idle").textContent = A.fmt(idleFee) + " so'm · " + session.idleMins + " min";
  }
  // A charge of 20 kWh or more counts toward rewards (js/rewards.js); straight after it, say how many there are now.
  if (session.stamp) {
    $("r-reward-row").classList.remove("hidden");
    $("r-reward").textContent = "+1 charge" + (A.qs("done") !== null ? " · you have " + A.rewardCharges() : "");
  }
  $("r-no").textContent = "R-" + String(session.at).slice(-8);
  $("r-span").textContent = time(session.startedAt || session.at - session.secs * 1000) + " · " + time(session.at);
  $("r-price").textContent = A.priceLabel();
  $("r-method").textContent = A.store.get("method", "Payme") + " wallet";

  /* Save as PDF: the browser's print dialog has "Save as PDF" */
  $("print").addEventListener("click", function () { window.print(); });

  $("share").addEventListener("click", function () {
    var text = A.config.brand + " receipt: " + st.name + ", " + session.kwh.toFixed(1) + " kWh, " + $("r-time").textContent;
    if (navigator.share) {
      navigator.share({ title: A.t("Charging receipt"), text: A.t(text) }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { A.toast("Receipt summary copied"); }, function () { A.toast(text); });
    } else {
      A.toast(text);
    }
  });

  /* Star rating, saved per station */
  var ratings = A.store.get("ratings", {});
  function renderStars() {
    var r = ratings[st.id] || 0;
    $("stars").innerHTML = [1, 2, 3, 4, 5].map(function (n) {
      var on = n <= r;
      return '<button type="button" class="icon-btn" role="radio" aria-checked="' + (n === r) + '" aria-label="' + n + (n === 1 ? " star" : " stars") + '" data-star="' + n + '" style="border-radius:12px;background:var(--bg);box-shadow:none">' +
        '<svg width="22" height="22" viewBox="0 0 24 24" fill="' + (on ? "#F2A33A" : "none") + '" stroke="' + (on ? "#F2A33A" : "#8E8E93") + '" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8L12 3z"/></svg></button>';
    }).join("");
    $("thanks").classList.toggle("hidden", !r);
  }
  $("stars").addEventListener("click", function (e) {
    var b = e.target.closest("[data-star]");
    if (!b) return;
    ratings[st.id] = Number(b.dataset.star);
    A.store.set("ratings", ratings);
    renderStars();
  });
  renderStars();

  /* Past receipts */
  var past = [];
  all.forEach(function (e, i) { if (e.type === "session") past.push({ e: e, i: i }); });
  $("past").innerHTML = past.length ? past.slice(0, 6).map(function (p) {
    var s = A.stationById(p.e.stationId);
    return '<a class="item" href="receipt.html?i=' + p.i + '"><span class="grow"><span class="t-title">' + A.esc(s.name) + '</span><span class="t-sub">' + A.when(p.e.at) + " · " + p.e.kwh.toFixed(1) + " kWh</span></span>" +
      '<span class="t-title" style="font-size:14px">−' + A.sessionCostLabel(p.e) + "</span></a>";
  }).join("") : '<div class="empty" style="margin:8px 0"><span class="t-sub">Your sessions will show up here.</span><a class="btn btn-dark sm" href="map.html">Find a charger</a></div>';
})();
