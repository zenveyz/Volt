/* Rewards page: the treats from js/rewards.js, and a counter that shows what a number of charges gets you.
   The example venues have no agreement with us, so their names are not shown here. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); }, P = window.Rewards.partners, n = 3;
  function form(k, one, few, many) { return k % 10 === 1 && k % 100 !== 11 ? one : k % 10 > 1 && k % 10 < 5 && (k % 100 < 12 || k % 100 > 14) ? few : many; }
  var T = {
    ru: { names: { croissant: "Круассан", hotdog: "Хот-дог", burger: "Бургер" }, charges: function (k) { return k + " " + form(k, "зарядка", "зарядки", "зарядок"); },
      left: function (k) { return "Ещё " + k + " " + form(k, "зарядка", "зарядки", "зарядок") + ", и первое угощение ваше."; }, get: function (a) { return "Хватит на " + a + "."; }, or: " или ",
      some: { croissant: function (k) { return k + " " + form(k, "круассан", "круассана", "круассанов"); }, hotdog: function (k) { return k + " " + form(k, "хот-дог", "хот-дога", "хот-догов"); }, burger: function (k) { return k + " " + form(k, "бургер", "бургера", "бургеров"); } } },
    uz: { names: { croissant: "Kruassan", hotdog: "Hot-dog", burger: "Burger" }, charges: function (k) { return k + " ta quvvatlash"; },
      left: function (k) { return "Yana " + k + " ta quvvatlash, va birinchi taom sizniki."; }, get: function (a) { return a.charAt(0).toUpperCase() + a.slice(1) + "ga yetadi."; }, or: " yoki ",
      some: { croissant: function (k) { return k + " ta kruassan"; }, hotdog: function (k) { return k + " ta hot-dog"; }, burger: function (k) { return k + " ta burger"; } } },
    en: { names: { croissant: "Croissant", hotdog: "Hot dog", burger: "Burger" }, charges: function (k) { return k + (k === 1 ? " charge" : " charges"); },
      left: function (k) { return k + (k === 1 ? " more charge" : " more charges") + " and the first treat is yours."; }, get: function (a) { return "Enough for " + a + "."; }, or: " or ",
      some: { croissant: function (k) { return k + (k === 1 ? " croissant" : " croissants"); }, hotdog: function (k) { return k + (k === 1 ? " hot dog" : " hot dogs"); }, burger: function (k) { return k + (k === 1 ? " burger" : " burgers"); } } }
  };
  function draw() {
    var t = T[SITE.lang], can = P.filter(function (p) { return p.cost <= n; });
    $("treats").innerHTML = P.map(function (p) {
      return '<div class="panel treat' + (p.cost <= n ? " on" : "") + '">' + Rewards.icon(p, 88) + "<div><h3>" + t.names[p.icon] + "</h3><p>" + t.charges(p.cost) + "</p></div></div>";
    }).join("");
    $("n").textContent = n;
    var least = Math.min.apply(null, P.map(function (p) { return p.cost; }));
    $("sum").textContent = can.length ? t.get(can.map(function (p) { return t.some[p.icon](Math.floor(n / p.cost)); }).reverse().join(t.or)) : t.left(least - n);
    $("less").disabled = n <= 1; $("more").disabled = n >= 12;
  }
  $("less").addEventListener("click", function () { n = Math.max(1, n - 1); draw(); });
  $("more").addEventListener("click", function () { n = Math.min(12, n + 1); draw(); });
  SITE.on(function (what) { if (what === "lang") draw(); });
  draw();
})();
