/* QR stickers for chargers (stickers.html).
   Each code holds a link to the mobile website: …/mobile/#charging/<station id>.
   The Scan button in the app reads it, and the phone's own camera app opens the same link. */
(function () {
  "use strict";
  var A = window.APP;
  var $ = function (id) { return document.getElementById(id); };

  function qrSvg(text) {
    if (!window.qrcode) return '<span class="t-sub">The QR code didn\'t load.</span>';
    var code = window.qrcode(0, "M");
    code.addData(text);
    code.make();
    var n = code.getModuleCount(), d = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (code.isDark(r, c)) d += "M" + c + " " + r + "h1v1h-1z";
    var size = n + 8;                                     // 4 light modules around the code, as scanners expect
    return '<svg viewBox="-4 -4 ' + size + " " + size + '" shape-rendering="crispEdges" role="img" aria-label="QR code">' +
      '<rect x="-4" y="-4" width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }

  var bolt = '<svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" fill="#3DD68C"/></svg>';
  $("stickers").innerHTML = (window.STATIONS || []).map(function (st) {
    var link = new URL("mobile/#charging/" + st.id, location.href).href;
    return '<div class="sticker">' +
      '<span class="brand"><i>' + bolt + "</i>" + A.esc(A.config.brand) + "</span>" +
      '<div class="code">' + qrSvg(link) + "</div>" +
      "<strong>" + A.esc(st.name) + "</strong>" +
      '<span class="id">Station code <b translate="no">' + A.esc(st.id) + "</b></span>" +
      '<span class="cta">Scan to start charging</span>' +
      "</div>";
  }).join("");

  $("print").addEventListener("click", function () { window.print(); });
})();
