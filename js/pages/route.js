/* Route preview to a station + links that open real maps apps. */
(function () {
  "use strict";
  var A = window.APP, C = window.CONNECTORS;
  var $ = function (id) { return document.getElementById(id); };
  var here = A.here();
  var st = A.stationById(A.qs("station") || A.store.get("lastStation", "city"));
  var s = A.status(st, A.car());

  var straight = A.distanceKm(here, st);
  var road = straight * 1.3;                                // rough road distance
  var minutes = Math.max(2, Math.round(road / 25 * 60));    // ~25 km/h average in the city

  A.store.set("lastStation", st.id);
  $("back").href = "map.html?station=" + st.id;
  $("reserve").href = "reserve.html?station=" + st.id + (s.cta === "queue" ? "&mode=queue" : "");
  $("st-name").textContent = st.name;
  $("st-addr").textContent = st.address;
  $("eta").textContent = minutes + " min";
  $("dist").textContent = "about " + A.km(road) + " km";
  $("chip").textContent = minutes + " min · " + A.km(road) + " km";

  var arrive = s.kind === "free" ? C[s.best.type].name + " is free · Bay " + s.best.bay
    : s.kind === "busy" ? "Queue about " + s.eta + " min" : "Check status before you go";
  var steps = [
    ["Start from " + here.label, "Your starting point"],
    ["Drive towards " + st.district, "About " + A.km(road) + " km"],
    ["Arrive at " + st.name, arrive]
  ];
  $("steps").innerHTML = steps.map(function (x, i) {
    return '<li class="row rise d' + (i + 2) + '" style="padding:12px 0">' +
      '<span class="tile round ' + (i === 2 ? "green" : "grey") + '" style="width:36px;height:36px;font-size:14px;font-weight:700">' + (i === 2 ? A.icon.bolt("#15A05A", 16) : i + 1) + "</span>" +
      '<span class="stack" style="gap:2px"><span class="t-title">' + A.esc(x[0]) + '</span><span class="t-sub">' + A.esc(x[1]) + "</span></span></li>";
  }).join("");

  $("yandex").href = "https://yandex.uz/maps/?rtext=" + here.lat + "," + here.lng + "~" + st.lat + "," + st.lng + "&rtt=auto";
  $("google").href = "https://www.google.com/maps/dir/?api=1&origin=" + here.lat + "," + here.lng + "&destination=" + st.lat + "," + st.lng + "&travelmode=driving";

  if (!window.L) { $("map-fallback").classList.remove("hidden"); return; }

  var map = L.map("map", { zoomControl: false, maxZoom: A.config.mapTiles.maxZoom }).setView([st.lat, st.lng], 13);
  A.addTiles(map);
  L.control.zoom({ position: "bottomright" }).addTo(map);

  // A gentle curve between the two points (a preview, not real roads)
  var a = [here.lat, here.lng], b = [st.lat, st.lng];
  var ctrl = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.18, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.18];
  var pts = [];
  for (var t = 0; t <= 1.0001; t += 1 / 30) {
    pts.push([
      (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * ctrl[0] + t * t * b[0],
      (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * ctrl[1] + t * t * b[1]
    ]);
  }
  L.polyline(pts, { color: "#fff", weight: 12, opacity: 1, lineCap: "round", className: "route-line" }).addTo(map);
  L.polyline(pts, { color: "#2F7BF6", weight: 7, opacity: 1, lineCap: "round", className: "route-line" }).addTo(map);
  setTimeout(function () {
    L.polyline(pts, { color: "#fff", weight: 2, opacity: .9, lineCap: "round", className: "route-flow", interactive: false }).addTo(map);
  }, 2100);

  L.marker(a, { icon: L.divIcon({ className: "", html: '<div class="me"><i></i><i></i></div>', iconSize: [20, 20], iconAnchor: [10, 10] }), interactive: false }).addTo(map);
  var col = A.colors[s.kind];
  L.marker(b, {
    icon: L.divIcon({
      className: "",
      html: '<div class="pin-wrap sel"><span class="pin-ring" style="background:' + col.pin + '"></span><span class="pin" style="background:' + col.pin + '">' + A.icon.bolt("#fff", 20) + "</span></div>",
      iconSize: [48, 48], iconAnchor: [24, 24]
    }),
    title: st.name
  }).addTo(map);

  map.fitBounds([a, b], { padding: [80, 80] });
})();
