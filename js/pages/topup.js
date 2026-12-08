/* Top up the demo wallet. No real payment happens here.
   Later: send the amount to your backend, which creates a Payme / Click / Uzum invoice. */
(function () {
  "use strict";
  var A = window.APP;
  var $ = function (id) { return document.getElementById(id); };
  var AMOUNTS = [50000, 100000, 200000, 500000];
  var METHODS = [
    { id: "Payme", sub: "Wallet app", letter: "P" },
    { id: "Click", sub: "Wallet app", letter: "C" },
    { id: "Uzum", sub: "Wallet app", letter: "U" },
    { id: "Humo", sub: "Bank card", letter: "H" },
    { id: "Uzcard", sub: "Bank card", letter: "U" }
  ];
  var state = { amt: 100000, method: A.store.get("method", "Payme"), auto: A.store.get("autoTopup", false) };

  function renderAmounts() {
    $("amounts").innerHTML = AMOUNTS.map(function (v) {
      return '<button type="button" class="choice" role="radio" aria-checked="' + (state.amt === v) + '" data-amt="' + v + '">' + A.fmt(v) + "</button>";
    }).join("");
  }
  function renderMethods() {
    $("method-list").innerHTML = METHODS.map(function (m) {
      var on = state.method === m.id;
      return '<button type="button" class="item' + (on ? " selected" : "") + '" role="radio" aria-checked="' + on + '" data-method="' + m.id + '" style="height:60px">' +
        '<span class="tile sm grey" style="width:36px;height:36px;border-radius:10px;font-size:14px">' + m.letter + "</span>" +
        '<span class="grow"><span class="t-title">' + m.id + '</span><span class="t-sub">' + m.sub + "</span></span>" +
        '<span class="radio-dot"></span></button>';
    }).join("");
  }
  function renderSummary() {
    var label = A.fmt(state.amt);
    $("s-amt").textContent = label + " so'm";
    $("s-method").textContent = state.method;
    $("s-method2").textContent = state.method;
    $("s-total").textContent = label;
    $("pay").textContent = "Pay with " + state.method;
    $("auto-switch").checked = state.auto;
    $("auto-sub").textContent = state.auto
      ? "On · tops up " + label + " so'm when your balance is low"
      : "Off · top up automatically when your balance is low";
  }

  $("amounts").addEventListener("click", function (e) {
    var b = e.target.closest("[data-amt]");
    if (!b) return;
    state.amt = Number(b.dataset.amt);
    $("custom").value = "";
    renderAmounts(); renderSummary();
  });
  $("custom").addEventListener("input", function () {
    var v = parseInt(this.value, 10);
    if (v > 0) { state.amt = v; renderAmounts(); renderSummary(); }
  });
  $("method-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-method]");
    if (!b) return;
    state.method = b.dataset.method;
    renderMethods(); renderSummary();
  });
  $("auto-switch").addEventListener("change", function () {
    state.auto = this.checked;
    A.store.set("autoTopup", state.auto);
    renderSummary();
    A.toast(state.auto ? "Auto top-up turned on" : "Auto top-up turned off");
  });

  $("pay").addEventListener("click", function () {
    if (!(state.amt >= 1000)) { A.toast("Enter an amount of at least 1 000 so'm"); return; }
    var btn = this;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>Processing…';
    setTimeout(function () {
      A.addBalance(state.amt);
      A.store.set("method", state.method);
      A.addActivity({ type: "topup", amount: state.amt, method: state.method });
      $("done-text").textContent = "+" + A.fmt(state.amt) + " so'm via " + state.method + " · New balance " + A.fmt(A.balance()) + " so'm";
      $("form-view").classList.add("hidden");
      $("done-view").classList.remove("hidden");
      btn.disabled = false;
      renderSummary();
    }, 1400);
  });

  $("again").addEventListener("click", function () {
    $("done-view").classList.add("hidden");
    $("form-view").classList.remove("hidden");
  });

  renderAmounts(); renderMethods(); renderSummary();
})();
