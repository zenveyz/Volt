/* Rewards for charging (demo).
   Every charge of 20 kWh or more (APP.config.rewardMinKwh) earns one charge for rewards. Partner venues
   swap charges for a coupon: the mobile app (mobile/index.html, Wallet) shows the cards and the coupons,
   and the cashier page (mobile/cashier.html) checks a coupon and marks it used.

   A coupon code is 9 digits, e.g. 104 527 318:
     1     the venue (PARTNERS id)
     045   the day it was issued (days since 1 Jan 2026, last three digits)
     273   a random part
     18    check digits (mod 97, so a mistyped digit is caught)
   The cashier page checks this without a server. Because the check runs in the browser, anyone who reads
   this file could make a code: real coupons would be issued and redeemed by the server, which also makes
   each one work only once at every till. In this demo "used" is remembered by the browser that marked it.

   Saved in this browser (APP.store):
     rewardEarned  number                       charges earned (APP.endSession adds one)
     rewardSpent   number                       charges swapped for coupons
     coupons       [{code, partner, cost, at}]  coupons this driver got, newest first
     usedCoupons   {code: {at, venue}}          coupons a cashier marked as used */
(function () {
  "use strict";
  var A = window.APP;
  var DAY = 864e5, EPOCH = Date.UTC(2026, 0, 1), VALID_DAYS = 7, SALT = 4242;

  // Example partners for the demo. There are no agreements with these venues.
  var PARTNERS = [
    { id: 1, venue: "Bon!", reward: "Croissant", cost: 2, icon: "croissant" },
    { id: 2, venue: "Oqtepa Lavash", reward: "Hot dog", cost: 3, icon: "hotdog" },
    { id: 3, venue: "Black Star Burger", reward: "Burger", cost: 4, icon: "burger" }
  ];
  function partner(id) {
    for (var i = 0; i < PARTNERS.length; i++) if (PARTNERS[i].id === id) return PARTNERS[i];
    return null;
  }
  // The treats as thin line drawings (one colour, takes the text colour), instead of emoji stickers.
  var ICONS = {
    croissant: '<path d="M2.8 16.4C3.6 9.8 7.4 5.4 12 5.4s8.4 4.4 9.2 11c-2.6-2.3-5.8-3.6-9.2-3.6s-6.6 1.3-9.2 3.6z"/><path d="m7.9 7.1 1.7 5.9M16.1 7.1l-1.7 5.9M12 5.4v7.4"/>',
    hotdog: '<path d="M4.2 9.5h15.6a2.25 2.25 0 0 1 0 4.5H4.2a2.25 2.25 0 0 1 0-4.5z"/><path d="M3.6 14q.3 3.5 3.9 3.5h9q3.6 0 3.9-3.5"/>' +
      '<path d="M5.2 9.5q.6-3 3.6-3h6.4q3 0 3.6 3"/><path d="m6.6 12.3 1.4-1 1.4 1 1.4-1 1.4 1 1.4-1 1.4 1 1.4-1 1.4 1"/>',
    burger: '<path d="M4.5 10.5c0-3.4 3.4-6 7.5-6s7.5 2.6 7.5 6z"/><path d="M10 7.4h.01M13.6 7.1h.01M12 8.9h.01"/>' +
      '<path d="M4.6 12.8h14.8a1.3 1.3 0 0 1 0 2.6H4.6a1.3 1.3 0 0 1 0-2.6z"/><path d="M4.5 17.6h15v.4a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 18z"/>'
  };
  function icon(p, size) {
    var s = size || 22;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (ICONS[p && p.icon] || "") + "</svg>";
  }

  function pad(n, width) { return String(n).padStart(width, "0"); }
  // Day number in local time, so a coupon made at 1 am still belongs to that day in Tashkent.
  function dayNo(ts) { return Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000 - EPOCH) / DAY); }
  function check(body) { return 98 - ((Number(body) + SALT) * 100) % 97; }      // body = the first 7 digits
  function makeCode(partnerId, ts) {
    var body = String(partnerId) + pad(((dayNo(ts) % 1000) + 1000) % 1000, 3) + pad(Math.floor(Math.random() * 1000), 3);
    return body + pad(check(body), 2);
  }
  function pretty(code) { return code.slice(0, 3) + " " + code.slice(3, 6) + " " + code.slice(6); }
  // The coupon code in typed digits ("104 527 318") or a scanned link (…/cashier.html#c=104527318).
  function findCode(text) {
    var t = String(text || "");
    var m = t.match(/[#?&]c=(\d{9})(?!\d)/);
    var digits = m ? m[1] : t.replace(/[\s-]/g, "");
    return /^\d{9}$/.test(digits) ? digits : null;
  }
  // The local date a day number stands for, e.g. "22 Dec".
  function dateLabel(day) { return A.dayMonth(new Date(2026, 0, 1 + day).getTime()); }
  // What a code means. {ok: false} when the digits don't add up.
  function inspect(code, now) {
    if (!/^\d{9}$/.test(code || "") || pad(check(code.slice(0, 7)), 2) !== code.slice(7)) return { ok: false };
    var p = partner(Number(code[0]));
    if (!p) return { ok: false };
    var today = dayNo(now || Date.now());
    var age = (((today - Number(code.slice(1, 4))) % 1000) + 1000) % 1000;       // days since it was issued
    var lastDay = today - age + VALID_DAYS - 1;
    return { ok: true, code: code, partner: p, expired: age >= VALID_DAYS, validUntil: dateLabel(lastDay), used: usedInfo(code) };
  }

  function charges() { return A.rewardCharges(); }
  function coupons() { return A.store.get("coupons", []); }
  // Swaps charges for a coupon. Returns its code, or null if there aren't enough charges.
  function take(partnerId) {
    var p = partner(partnerId);
    if (!p || charges() < p.cost) return null;
    var list = coupons(), code, tries = 0;
    do { code = makeCode(p.id, Date.now()); }
    while (tries++ < 20 && list.some(function (c) { return c.code === code; }));
    A.store.set("rewardSpent", A.store.get("rewardSpent", 0) + p.cost);
    list.unshift({ code: code, partner: p.id, cost: p.cost, at: Date.now() });
    A.store.set("coupons", list.slice(0, 20));
    return code;
  }
  // "+1 charge (demo)": lets a presentation skip the charging time.
  function addDemoCharge() { A.store.set("rewardEarned", A.store.get("rewardEarned", 0) + 1); }
  function usedInfo(code) { return A.store.get("usedCoupons", {})[code] || null; }
  function markUsed(code, venueId) {
    var used = A.store.get("usedCoupons", {});
    used[code] = { at: Date.now(), venue: venueId };
    A.store.set("usedCoupons", used);
  }
  // Link in the coupon's QR code. Both pages that use this file are in mobile/.
  function link(code) { return new URL("cashier.html#c=" + code, location.href).href; }

  window.Rewards = {
    partners: PARTNERS, partner: partner, icon: icon, charges: charges, coupons: coupons, take: take, addDemoCharge: addDemoCharge,
    inspect: inspect, findCode: findCode, pretty: pretty, usedInfo: usedInfo, markUsed: markUsed, link: link
  };
})();
