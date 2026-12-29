/* pay.html: the page another phone opens from the QR code on the top-up page.
   With the Kosmic server: pay.html?r=<payment request id>. Paying marks the request as paid and the
   top-up page (which asks every 2 seconds) credits the wallet.
   Without the server (the static copy of the site): pay.html?amount=<so'm>. It still shows the flow,
   but nothing reaches the first phone. No real money moves either way: a real version would open the
   Payme or Click checkout here. */
(function () {
  "use strict";
  var A = window.APP;
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var id = params.get("r");
  var amount = parseInt(params.get("amount"), 10);
  var buttons = document.querySelectorAll("[data-pay]");

  function show(view) {
    ["pay-view", "paid-view", "gone-view"].forEach(function (v) { $(v).classList.toggle("hidden", v !== view); });
  }
  function gone(title, text) {
    $("gone-title").textContent = title;
    $("gone-text").textContent = text;
    show("gone-view");
  }
  var apWrap = $("ap-wrap"), apDefined = false, isReady = false;
  if (A.lang() === "ru") $("apple-pay").setAttribute("locale", "ru-RU");   // Apple's button has Russian, not Uzbek
  function showApplePay() { if (apDefined && isReady) apWrap.classList.remove("hidden"); }
  if (window.customElements) customElements.whenDefined("apple-pay-button").then(function () { apDefined = true; showApplePay(); });
  function ready(amt) {
    amount = amt;
    isReady = true;
    $("p-amt").textContent = A.fmt(amt);
    buttons.forEach(function (b) { b.disabled = false; });
    showApplePay();
  }
  var EXPIRED = ["This link has expired", "Payment links work for 15 minutes. Ask for a new QR code."];
  var PAID = ["Already paid", "Someone has already paid for this top-up."];

  if (id && A.online) {
    A.api("/api/pay-requests/" + encodeURIComponent(id)).then(function (b) {
      if (b.status === "waiting") ready(b.amount);
      else if (b.status === "paid") gone(PAID[0], PAID[1]);
      else gone(EXPIRED[0], EXPIRED[1]);
    }).catch(function () {
      gone("This link doesn't work", "It may be mistyped, or the Kosmic server was restarted. Ask for a new QR code.");
    });
  } else if (!id && amount >= 1000 && amount <= 10000000) {
    ready(amount);
  } else {
    gone("This link doesn't work", "Ask for a new QR code.");
  }

  /* Pays with Payme, Click or Apple Pay. undo() puts the pressed button back if the server says no. */
  var busy = false;
  function pay(method, undo) {
    busy = true;
    buttons.forEach(function (b) { b.disabled = true; });
    apWrap.classList.add("locked");
    function paid() {
      $("paid-text").textContent = A.fmt(amount) + " so'm paid with " + method + ". " +
        (id ? "The other phone shows the top-up in a moment." : "In this demo copy of the site the other phone isn't told about it.");
      show("paid-view");
    }
    function retry(message) {
      busy = false;
      undo();
      buttons.forEach(function (b) { b.disabled = false; });
      apWrap.classList.remove("locked");
      A.toast(message);
    }
    setTimeout(function () {                             // stands in for the Payme / Click / Apple Pay checkout
      if (!id) { paid(); return; }
      A.api("/api/pay-requests/" + encodeURIComponent(id) + "/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: method })
      }).then(paid, function (err) {
        if (/already paid/i.test(err.message)) gone(PAID[0], PAID[1]);
        else if (/expired/i.test(err.message)) gone(EXPIRED[0], EXPIRED[1]);
        else retry(err.message);
      });
    }, 1200);
  }

  buttons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (busy) return;
      var method = btn.dataset.pay, label = btn.textContent;
      btn.classList.add("is-busy");
      btn.innerHTML = '<span class="spinner' + (btn.classList.contains("btn-dark") ? "" : " dark") + '"></span>Paying with ' + method + "…";
      pay(method, function () { btn.classList.remove("is-busy"); btn.textContent = label; });
    });
  });
  // Apple Pay: Apple's own button (Apple Pay JS SDK). A real version runs it through Click's checkout.
  $("apple-pay").addEventListener("click", function () {
    if (busy || !isReady) return;
    apWrap.classList.add("is-busy");
    pay("Apple Pay", function () { apWrap.classList.remove("is-busy"); });
  });
})();
