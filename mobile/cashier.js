/* Cashier page (mobile/cashier.html): check a driver's coupon and mark it as given.
   Opened by scanning the coupon's QR code (…/cashier.html#c=<code>) or by typing the 9 digits.
   Saved in this browser: cashierVenue (which partner this till belongs to) and usedCoupons (js/rewards.js). */
(function () {
  "use strict";
  var A = window.APP, R = window.Rewards;
  var $ = function (id) { return document.getElementById(id); };
  var OK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7.5 12.5 3 3 6-6.5"/></svg>';
  var NO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m9 9 6 6M15 9l-6 6"/></svg>';
  var current = null;                                   // the coupon on screen

  // Which venue this till belongs to. The first coupon link opened here picks it, after that it's saved.
  var linked = R.findCode(location.hash);
  var saved = A.store.get("cashierVenue", null);
  if (!R.partner(saved) && linked && R.inspect(linked).ok) {
    saved = R.inspect(linked).partner.id;
    A.store.set("cashierVenue", saved);
  }
  // The venue picker: one card per partner (its treat's emoji and name); tap a card to switch.
  var venueId = R.partner(saved) ? Number(saved) : R.partners[0].id;
  function venue() { return R.partner(venueId); }
  function renderVenues() {
    $("venue").innerHTML = R.partners.map(function (p) {
      var on = p.id === venueId;
      return '<button type="button" class="venue tone-' + p.tone + '" role="radio" aria-checked="' + on + '" data-venue="' + p.id + '">' +
        '<span class="venue-tick" aria-hidden="true">' + A.icon.check(11) + "</span>" +
        '<span class="venue-emoji" aria-hidden="true">' + p.emoji + "</span>" +
        '<span class="venue-name" translate="no">' + A.esc(p.venue) + "</span></button>";
    }).join("");
  }
  $("venue").addEventListener("click", function (e) {
    var b = e.target.closest("[data-venue]");
    if (!b || Number(b.dataset.venue) === venueId) return;
    venueId = Number(b.dataset.venue);
    A.store.set("cashierVenue", venueId);
    renderVenues();
    renderToday();
    if (current) check(current);
  });
  renderVenues();

  function what(p) {
    return '<div class="cs-what"><span class="rw-emoji" aria-hidden="true">' + p.emoji + "</span>" +
      '<span><strong>' + A.esc(p.reward) + '</strong><span class="t-sub" translate="no">' + A.esc(p.venue) + "</span></span></div>";
  }
  function show(kind, title, body) {
    $("result").innerHTML = '<div class="cs-result ' + kind + ' rise"><span class="cs-title">' + (kind === "ok" ? OK : NO) +
      "<span>" + title + "</span></span>" + (body || "") + "</div>";
  }

  // Shows what the code means: valid here, for another venue, used, expired, or not a coupon at all.
  function check(raw) {
    var code = R.findCode(raw);
    if (!code) {
      current = null;
      show("bad", "That isn't a coupon code", '<span class="t-sub">A code has 9 digits.</span>');
      return;
    }
    $("cc").value = R.pretty(code);
    var info = R.inspect(code);
    if (!info.ok) {
      current = null;
      show("bad", "No such coupon", '<span class="t-sub">Check the digits and try again.</span>');
      return;
    }
    current = code;
    var p = info.partner;
    if (info.used) {
      show("bad", "Already used", what(p) + '<span class="t-sub">Used · ' + A.when(info.used.at) + "</span>");
    } else if (info.expired) {
      show("bad", "Expired", what(p) + '<span class="t-sub">It was valid until ' + info.validUntil + "</span>");
    } else if (p.id !== venue().id) {
      show("warn", "This coupon is for " + A.esc(p.venue), what(p) + '<span class="t-sub">Ask the driver to use it there.</span>');
    } else {
      show("ok", "Valid coupon", what(p) + '<span class="t-sub">Valid until ' + info.validUntil + "</span>" +
        '<button class="btn btn-dark lg block" type="button" id="give">Mark as given</button>');
      $("give").addEventListener("click", function () { give(code); });
    }
  }
  function give(code) {
    R.markUsed(code, venue().id);
    var tapped = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    if (navigator.vibrate && tapped) navigator.vibrate(30);
    show("ok", "Given", what(R.inspect(code).partner) + '<span class="t-sub">Coupon used · ' + A.clock(Date.now()) + "</span>");
    A.toast("Coupon used");
    renderToday();
  }

  // Coupons this venue took today.
  function renderToday() {
    var used = A.store.get("usedCoupons", {}), v = venue().id, today = new Date().toDateString();
    var rows = Object.keys(used).filter(function (code) {
      return used[code].venue === v && new Date(used[code].at).toDateString() === today;
    }).sort(function (a, b) { return used[b].at - used[a].at; });
    $("today").innerHTML = rows.length ? rows.map(function (code) {
      var p = R.partner(Number(code[0])) || venue();
      return '<div class="item"><span class="tile sm rw-tile tone-' + p.tone + '" aria-hidden="true">' + p.emoji + "</span>" +
        '<span class="grow"><span class="t-title">' + A.esc(p.reward) + '</span><span class="t-sub" translate="no">' + R.pretty(code) + "</span></span>" +
        '<span class="t-sub">' + A.clock(used[code].at) + "</span></div>";
    }).join("") : '<div class="empty"><span class="t-sub">No coupons yet today.</span></div>';
  }

  // Typing: digits only, grouped 3 · 3 · 3 as on the driver's screen.
  $("cc").addEventListener("input", function () {
    var d = this.value.replace(/\D/g, "").slice(0, 9);
    this.value = d.replace(/(\d{3})(?=\d)/g, "$1 ");
  });
  $("check-form").addEventListener("submit", function (e) {
    e.preventDefault();
    $("cc").blur();
    check($("cc").value);
  });

  var camera = null;
  $("cam-open").addEventListener("click", function () {
    if (!window.QrScan) { A.toast("Couldn't open the camera. Enter the code instead."); return; }
    if (camera) camera.close();
    camera = QrScan.open($("app"), {
      match: function (text) { var c = R.findCode(text); return c && R.inspect(c).ok ? c : null; },
      aim: "Point the camera at the coupon's QR code",
      wrong: "This QR code isn't a Volt coupon",
      onFound: check,
      onManual: function () { setTimeout(function () { $("cc").focus(); }, 50); },
      onClose: function () { camera = null; }
    });
  });

  // A coupon link opened on this page (its QR code, or the driver's demo button).
  function fromHash() { var c = R.findCode(location.hash); if (c) check(c); }
  window.addEventListener("hashchange", fromHash);
  renderToday();
  fromHash();
})();
