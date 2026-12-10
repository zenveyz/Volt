/* Help (searchable FAQ) and notification settings. help.html?tab=notify opens the second tab. */
(function () {
  "use strict";
  var A = window.APP;
  var $ = function (id) { return document.getElementById(id); };
  var CHEVRON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6E6E73" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  var FAQS = [
    ["How do I start charging?", "Plug the cable into your car, then scan the QR code on the charger or press Start charging on the station page. Charging starts in a few seconds and you can follow it live."],
    ["Which connectors are supported?", "GB/T, CCS2, Type 2 and CHAdeMO. Save your car once and the map only shows chargers that fit it."],
    ["How does status checking work?", "Drivers confirm in one tap whether a charger is free, busy or broken. Each station shows when it was last checked and by how many drivers."],
    ["How do I pay?", "Top up your wallet with Payme, Click, Apple Pay or any Uzcard, Humo, Visa or Mastercard card. Someone else can also pay for you: show them a QR code from the top-up page. Each session is paid from the wallet when it ends."],
    ["Where are my receipts?", "Open Wallet & account and tap Receipts. Every session has a receipt you can save as a PDF or share."],
    ["What if a charger is broken?", "Open the station on the map and report it. Other drivers see it as offline and the station owner gets an alert."]
  ];
  var ALERTS = [
    ["n80", "Battery reaches 80%", "So you can free the bay for the next driver"],
    ["resv", "Reservation ending", "5 minutes before your hold runs out"],
    ["fav", "Favorite station is free", "When a saved station has a free connector"],
    ["low", "Low wallet balance", "Before your next session would fail"],
    ["news", "News and offers", "New stations and bonus promotions"]
  ];
  var open = 0, query = "";
  var alerts = A.store.get("alerts", { n80: true, resv: true, fav: true, low: true, news: false });

  function renderFaqs() {
    var list = FAQS.map(function (f, i) { return { q: f[0], a: f[1], i: i }; }).filter(function (f) {
      return !query || (f.q + " " + f.a).toLowerCase().indexOf(query) !== -1;
    });
    $("faqs").innerHTML = list.length ? list.map(function (f) {
      var isOpen = open === f.i;
      return '<div><button type="button" class="faq-q" aria-expanded="' + isOpen + '" data-faq="' + f.i + '"><span style="flex:1">' + A.esc(f.q) + "</span>" + CHEVRON + "</button>" +
        (isOpen ? '<p class="faq-a">' + A.esc(f.a) + "</p>" : "") + "</div>";
    }).join("") : '<div class="empty" style="margin:8px 0"><strong>No answers for that</strong><span class="t-sub">Ask us on Telegram instead.</span></div>';
  }
  function renderAlerts() {
    $("alerts").innerHTML = ALERTS.map(function (a) {
      var on = !!alerts[a[0]];
      return '<label class="row" style="padding:16px 0;cursor:pointer">' +
        '<span class="tile sm ' + (on ? "green" : "grey") + '" style="width:36px;height:36px;border-radius:10px"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="' + (on ? "#06733E" : "#8E8E93") + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg></span>' +
        '<span class="stack" style="flex:1;gap:2px"><span class="t-title">' + a[1] + '</span><span class="t-sub">' + a[2] + "</span></span>" +
        '<input class="switch" type="checkbox" role="switch" data-alert="' + a[0] + '"' + (on ? " checked" : "") + "></label>";
    }).join("");
    var count = ALERTS.filter(function (a) { return alerts[a[0]]; }).length;
    $("alerts-count").textContent = count + " of " + ALERTS.length + " alerts on";
  }
  function showTab(tab) {
    var help = tab !== "notify";
    $("tab-help").setAttribute("aria-selected", String(help));
    $("tab-notify").setAttribute("aria-selected", String(!help));
    $("panel-help").classList.toggle("hidden", !help);
    $("panel-notify").classList.toggle("hidden", help);
  }

  $("faqs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-faq]");
    if (!b) return;
    var i = Number(b.dataset.faq);
    open = open === i ? -1 : i;
    renderFaqs();
  });
  $("faq-search").addEventListener("input", function () {
    query = this.value.trim().toLowerCase();
    open = -1;
    renderFaqs();
  });
  $("alerts").addEventListener("change", function (e) {
    var key = e.target.dataset.alert;
    if (!key) return;
    alerts[key] = e.target.checked;
    A.store.set("alerts", alerts);
    renderAlerts();
  });
  $("tab-help").addEventListener("click", function () { showTab("help"); });
  $("tab-notify").addEventListener("click", function () { showTab("notify"); });

  renderFaqs();
  renderAlerts();
  showTab(A.qs("tab"));
})();
