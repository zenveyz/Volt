/* Top up the demo wallet. No real money moves here.
   Three ways to pay:
   - Payme or Click (wallet apps). Later: your backend creates an invoice and the app opens to confirm.
   - By card (Uzcard, Humo, Visa, Mastercard). Later: the number goes straight from this page to the
     payment provider's card API (number + expiry → SMS code → verified card), so your server never
     sees it. Here nothing is sent or kept: the fields are cleared when you leave the screen.
   - From another phone: a payment link shown as a QR code. With the Kosmic server running, the other
     phone opens pay.html and pays, and this page notices within 2 seconds.
   Open a screen straight away with topup.html#card or topup.html#qr. */
(function () {
  "use strict";
  var A = window.APP;
  var $ = function (id) { return document.getElementById(id); };
  var AMOUNTS = [50000, 100000, 200000, 500000];
  var METHODS = [
    { id: "Payme", sub: "Wallet app", letter: "P" },
    { id: "Click", sub: "Wallet app", letter: "C" }
  ];
  var savedMethod = A.store.get("method", "Payme");
  var state = {
    amt: 100000,
    method: METHODS.some(function (m) { return m.id === savedMethod; }) ? savedMethod : "Payme",
    auto: A.store.get("autoTopup", false)
  };

  /* ---------- Screens ---------- */
  var VIEWS = ["form-view", "card-view", "qr-view", "done-view"];
  function showView(id) {
    VIEWS.forEach(function (v) { $(v).classList.toggle("hidden", v !== id); });
    if (id !== "qr-view") stopQr();
    if (id !== "card-view") clearCard();
    window.scrollTo(0, 0);
  }
  function finish(amount, method) {
    A.addBalance(amount);
    A.addActivity({ type: "topup", amount: amount, method: method });
    $("done-text").textContent = "+" + A.fmt(amount) + " so'm via " + method + " · New balance " + A.fmt(A.balance()) + " so'm";
    showView("done-view");
  }
  function busy(btn, on, label) {                       // spinner on a button while "the provider" works
    btn.disabled = on;
    btn.classList.toggle("is-busy", on);
    if (on) btn.innerHTML = '<span class="spinner"></span>' + label;
    else btn.textContent = label;
  }
  function amountOk() {
    if (state.amt >= 1000) return true;
    A.toast("Enter an amount of at least 1 000 so'm");
    return false;
  }

  /* ---------- Amount, wallet apps, auto top-up ---------- */
  function renderAmounts() {
    $("amounts").innerHTML = AMOUNTS.map(function (v) {
      return '<button type="button" class="choice" role="radio" aria-checked="' + (state.amt === v) + '" data-amt="' + v + '">' + A.fmt(v) + "</button>";
    }).join("");
  }
  function renderMethods() {
    $("method-list").innerHTML = METHODS.map(function (m) {
      var on = state.method === m.id;
      return '<button type="button" class="item' + (on ? " selected" : "") + '" role="radio" aria-checked="' + on + '" data-method="' + m.id + '" style="height:60px">' +
        '<span class="tile sm grey pay-ico" style="font-size:14px;font-weight:700">' + m.letter + "</span>" +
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
    if (!amountOk()) return;
    var btn = this, amount = state.amt;
    busy(btn, true, "Processing…");
    setTimeout(function () {
      A.store.set("method", state.method);
      busy(btn, false, "Pay with " + state.method);
      finish(amount, state.method);
    }, 1400);
  });
  /* ---------- Apple Pay ----------
     Apple's own button from the Apple Pay JS SDK (it draws the official mark, so never redraw it).
     Click's checkout takes Apple Pay, so a real version asks the backend for a Click invoice and
     Apple Pay runs there. Here it only finishes the example top-up. */
  // Apple draws the words on its button. It has Russian but no Uzbek, so in Uzbek it shows only the Apple Pay mark.
  if (A.lang() === "ru") $("apple-pay").setAttribute("locale", "ru-RU");
  if (A.lang() === "uz") $("apple-pay").setAttribute("type", "plain");
  if (window.customElements) customElements.whenDefined("apple-pay-button").then(function () {
    $("ap-wrap").classList.remove("hidden");
  });
  $("apple-pay").addEventListener("click", function () {
    var wrap = $("ap-wrap"), amount = state.amt;
    if (wrap.classList.contains("is-busy") || !amountOk()) return;
    wrap.classList.add("is-busy");
    setTimeout(function () {
      wrap.classList.remove("is-busy");
      finish(amount, "Apple Pay");
    }, 1400);
  });

  $("again").addEventListener("click", function () { showView("form-view"); renderSummary(); });
  document.querySelectorAll("[data-back]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (/^#(card|qr)$/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
      showView("form-view");
    });
  });

  /* ---------- Pay by card ---------- */
  var card = { brand: "", last4: "", amount: 0, resendTimer: null };
  function cardBrand(digits) {
    if (/^8600/.test(digits)) return "Uzcard";
    if (/^9860/.test(digits)) return "Humo";
    if (/^4/.test(digits)) return "Visa";
    if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
    return "";
  }
  function clearCard() {                                // nothing about the card stays on the page
    ["cc-num", "cc-exp", "otp"].forEach(function (id) { $(id).value = ""; });
    ["cc-field", "exp-field", "otp-field"].forEach(function (id) { $(id).classList.remove("invalid"); });
    $("cc-brand").textContent = "";
    card.brand = card.last4 = "";
    clearInterval(card.resendTimer);
    $("card-step1").classList.remove("hidden");
    $("card-step2").classList.add("hidden");
  }
  function openCard() {
    if (!amountOk()) return;
    card.amount = state.amt;
    $("card-amt").textContent = A.fmt(card.amount);
    $("card-pay").textContent = "Pay " + A.fmt(card.amount) + " so'm";
    showView("card-view");
    $("cc-num").focus();
  }
  $("open-card").addEventListener("click", openCard);
  $("cc-num").addEventListener("input", function () {
    var d = this.value.replace(/\D/g, "").slice(0, 16);
    this.value = d.replace(/(\d{4})(?=\d)/g, "$1 ");
    $("cc-brand").textContent = cardBrand(d);
    $("cc-field").classList.remove("invalid");
    if (d.length === 16) $("cc-exp").focus();
  });
  $("cc-exp").addEventListener("input", function () {
    var d = this.value.replace(/\D/g, "").slice(0, 4);
    this.value = d.length > 2 ? d.slice(0, 2) + "/" + d.slice(2) : d;
    $("exp-field").classList.remove("invalid");
  });
  function expiryOk(v) {
    var m = /^(\d{2})\/(\d{2})$/.exec(v);
    if (!m) return false;
    var month = Number(m[1]), year = 2000 + Number(m[2]), now = new Date();
    if (month < 1 || month > 12) return false;
    return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
  }
  function startResendTimer() {
    var left = 59, btn = $("otp-resend");
    clearInterval(card.resendTimer);
    btn.disabled = true;
    btn.textContent = "Send the code again in 0:59";
    card.resendTimer = setInterval(function () {
      left -= 1;
      if (left > 0) { btn.textContent = "Send the code again in 0:" + (left < 10 ? "0" : "") + left; return; }
      clearInterval(card.resendTimer);
      btn.disabled = false;
      btn.textContent = "Send the code again";
    }, 1000);
  }
  $("card-pay").addEventListener("click", function () {
    var digits = $("cc-num").value.replace(/\D/g, "");
    var brand = cardBrand(digits);
    if (digits.length !== 16 || !brand) {
      $("cc-field").classList.add("invalid");
      A.toast(digits.length !== 16 ? "Enter all 16 digits of the card" : "We take Uzcard, Humo, Visa and Mastercard");
      $("cc-num").focus();
      return;
    }
    if (!expiryOk($("cc-exp").value)) {
      $("exp-field").classList.add("invalid");
      A.toast("Check the expiry date, for example 08/29");
      $("cc-exp").focus();
      return;
    }
    var btn = this, label = btn.textContent;
    card.brand = brand;
    card.last4 = digits.slice(-4);
    busy(btn, true, "Checking the card…");
    setTimeout(function () {
      busy(btn, false, label);
      $("cc-num").value = "";                            // the number is no longer needed on this page
      $("cc-exp").value = "";
      $("card-last").textContent = card.brand + " •• " + card.last4;
      $("card-step1").classList.add("hidden");
      $("card-step2").classList.remove("hidden");
      startResendTimer();
      $("otp").focus();
    }, 900);
  });
  $("otp").addEventListener("input", function () {
    this.value = this.value.replace(/\D/g, "").slice(0, 6);
    $("otp-field").classList.remove("invalid");
  });
  $("otp-resend").addEventListener("click", function () {
    startResendTimer();
    A.toast("A new code is on its way");
  });
  $("otp-ok").addEventListener("click", function () {
    if ($("otp").value.length !== 6) {
      $("otp-field").classList.add("invalid");
      A.toast("Enter the 6-digit code from the SMS");
      $("otp").focus();
      return;
    }
    var btn = this, label = card.brand + " •• " + card.last4;
    busy(btn, true, "Paying…");
    setTimeout(function () {
      busy(btn, false, "Confirm payment");
      finish(card.amount, label);
    }, 1200);
  });

  /* ---------- Pay from another phone (QR) ---------- */
  var qr = null;                                         // { id, amount, url, expiresAt, tick, poll }
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
  function pageDir() { return location.pathname.slice(0, location.pathname.lastIndexOf("/") + 1); }
  function stopQr() {
    if (!qr) return;
    clearInterval(qr.tick);
    clearInterval(qr.poll);
    qr = null;
  }
  function setQrStatus(kind, text) {
    var el = $("qr-status");
    var off = kind !== "wait";
    $("qr-share").disabled = $("qr-copy").disabled = off;
    $("qr").classList.toggle("faded", off);
    if (kind === "wait") el.innerHTML = '<span class="spinner dark"></span><span>Waiting for payment · <span id="qr-left">15:00</span></span>';
    else if (kind === "loading") el.innerHTML = '<span class="spinner dark"></span><span>Making a payment link…</span>';
    else el.innerHTML = "<span>" + A.esc(text) + '</span> <button class="btn-link" type="button" data-qr-new>Make a new code</button>';
  }
  function drawQr(text) {
    if (!window.qrcode) {
      $("qr").innerHTML = '<span class="t-sub" style="padding:16px;text-align:center">The QR code didn\'t load. Use “Share link” instead.</span>';
      return;
    }
    var code = window.qrcode(0, "M");
    code.addData(text);
    code.make();
    var n = code.getModuleCount(), d = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (code.isDark(r, c)) d += "M" + c + " " + r + "h1v1h-1z";
    var size = n + 8;                                     // 4 light modules around the code, as scanners expect
    $("qr").innerHTML = '<svg viewBox="-4 -4 ' + size + " " + size + '" shape-rendering="crispEdges" aria-hidden="true">' +
      '<rect x="-4" y="-4" width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }
  function tick() {
    if (!qr) return;
    var left = Math.max(0, qr.expiresAt - Date.now()), s = Math.ceil(left / 1000);
    var el = $("qr-left");
    if (el) el.textContent = Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
    if (!left) { stopQr(); setQrStatus("expired", "This code has expired."); }
  }
  function poll() {
    var id = qr && qr.id;
    if (!id) return;
    A.api("/api/pay-requests/" + id).then(function (b) {
      if (!qr || qr.id !== id) return;
      if (b.status === "paid") {
        var amount = qr.amount;
        stopQr();
        finish(amount, b.method + " · another phone");
      } else if (b.status === "expired") {
        stopQr();
        setQrStatus("expired", "This code has expired.");
      }
    }).catch(function () { /* a network hiccup: try again on the next round */ });
  }
  function startQr(r) {
    qr = r;
    drawQr(r.url);
    setQrStatus("wait");
    tick();
    qr.tick = setInterval(tick, 1000);
    if (r.id) qr.poll = setInterval(poll, 2000);
  }
  function openQr() {
    if (!amountOk()) return;
    stopQr();
    var amount = state.amt;
    $("qr-amt").textContent = A.fmt(amount);
    $("qr-offline").classList.toggle("hidden", A.online);
    $("qr").innerHTML = "";
    showView("qr-view");
    var expiresAt = Date.now() + 15 * 60 * 1000;
    if (!A.online) {                                      // no server: the link carries the amount only
      startQr({ amount: amount, url: location.origin + pageDir() + "pay.html?amount=" + amount, expiresAt: expiresAt });
      return;
    }
    setQrStatus("loading");
    A.api("/api/pay-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: amount })
    }).then(function (b) {
      if ($("qr-view").classList.contains("hidden")) return;   // left the screen meanwhile
      var host = LOCAL.test(location.hostname) && b.lanBase ? b.lanBase : location.origin;  // "localhost" won't open on another phone
      startQr({ id: b.id, amount: b.amount, url: host + pageDir() + "pay.html?r=" + encodeURIComponent(b.id), expiresAt: expiresAt });
    }).catch(function (err) {
      setQrStatus("error", "Couldn't make a payment link. " + err.message);
    });
  }
  function copyText(text) {                               // works on plain http too, where the clipboard API is off
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var t = document.createElement("textarea");
      t.value = text;
      t.setAttribute("readonly", "");
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.appendChild(t);
      t.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      t.remove();
      if (ok) resolve(); else reject(new Error("copy blocked"));
    });
  }
  $("open-qr").addEventListener("click", openQr);
  $("qr-status").addEventListener("click", function (e) { if (e.target.closest("[data-qr-new]")) openQr(); });
  $("qr-copy").addEventListener("click", function () {
    if (!qr) return;
    var url = qr.url;
    copyText(url).then(function () { A.toast("Link copied"); }, function () { A.toast(url); });
  });
  $("qr-share").addEventListener("click", function () {
    if (!qr) return;
    var url = qr.url;
    if (navigator.share) {
      navigator.share({ title: A.t("Pay for my Kosmic top-up"), text: A.t(A.fmt(qr.amount) + " so'm for my EV charging wallet"), url: url })
        .catch(function () { /* closed the share sheet */ });
    } else {
      copyText(url).then(function () { A.toast("Link copied. Send it to whoever will pay."); }, function () { A.toast(url); });
    }
  });
  $("qr-demo").addEventListener("click", function () {
    if (!qr) return;
    var amount = qr.amount;
    stopQr();
    finish(amount, "another phone (demo)");
  });

  /* ---------- Start ---------- */
  renderAmounts(); renderMethods(); renderSummary();
  if (location.hash === "#card") openCard();
  else if (location.hash === "#qr") openQr();
})();
