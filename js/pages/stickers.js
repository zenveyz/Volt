/* QR stickers for chargers (stickers.html).
   Each code holds a link to the mobile website: …/mobile/#charging/<station id>.
   The Scan button in the app reads it, and the phone's own camera app opens the same link. */
(function () {
  "use strict";
  var A = window.APP;
  var $ = function (id) { return document.getElementById(id); };

  var bolt = '<svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" fill="#3DD68C"/></svg>';
  $("stickers").innerHTML = (window.STATIONS || []).map(function (st) {
    var link = new URL("mobile/#charging/" + st.id, location.href).href;
    return '<div class="sticker">' +
      '<span class="brand"><i>' + bolt + "</i>" + A.esc(A.config.brand) + "</span>" +
      '<div class="code">' + A.qrSvg(link) + "</div>" +
      "<strong>" + A.esc(st.name) + "</strong>" +
      '<span class="id">Station code <b translate="no">' + A.esc(st.id) + "</b></span>" +
      '<span class="cta">Scan to start charging</span>' +
      "</div>";
  }).join("");

  $("print").addEventListener("click", function () { window.print(); });
})();
