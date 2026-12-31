/* QR stickers for chargers (stickers.html).
   Each code holds a link to the mobile website: …/mobile/#charging/<station id>.
   The Scan button in the app reads it, and the phone's own camera app opens the same link. */
(function () {
  "use strict";
  var A = window.APP;
  var $ = function (id) { return document.getElementById(id); };

  $("stickers").innerHTML = (window.STATIONS || []).map(function (st) {
    var link = new URL("mobile/#charging/" + st.id, location.href).href;
    return '<div class="sticker">' +
      '<span class="brand"><img src="img/favicon.svg" width="20" height="20" alt="">' + A.esc(A.config.brand) + "</span>" +
      '<div class="code">' + A.qrSvg(link) + "</div>" +
      "<strong>" + A.esc(st.name) + "</strong>" +
      '<span class="id">Station code <b translate="no">' + A.esc(st.id) + "</b></span>" +
      '<span class="cta">Scan to start charging</span>' +
      "</div>";
  }).join("");

  $("print").addEventListener("click", function () { window.print(); });
})();
