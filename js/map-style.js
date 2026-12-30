/* The map's look, shared by the phone app (mobile/mobile.js) and the website's map (js/pages/map.js).
   Vector map from OpenFreeMap (free, no key), drawn by MapLibre. Both themes use the detailed
   "Liberty" style, recoloured with our own palette: natural but soft (green parks, blue water,
   white roads, no yellow) by day, and the same in dark graphite at night.
   Changing the theme repaints the map in place: MAPSTYLE.paint(map, dark). */
(function () {
  "use strict";
  var MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
  var PALETTE = {
    light: {   // natural but soft: green parks, blue water, white roads, no yellow
      land: "#F4F3EE", resid: "#EFEDE7", park: "#D3E6C6", parkLine: "#C4DCB4", wood: "#CDE2BE",
      ice: "#EEF2F3", pitch: "#D9EACD", hospital: "#F3E6E4", school: "#EEEBE1", sand: "#F0EBDC",
      aeroway: "#EAE8E1", runway: "#F8F7F3", water: "#AFD2EC",
      minor: "#FFFFFF", minorCasing: "#DEDAD1", path: "#FFFFFF", secondary: "#FFFFFF", major: "#FFFFFF",
      motorway: "#FFFFFF", majorCasing: "#D0CBC0", rail: "#D2CEC5",
      bldg: "#EAE8E1", bldgLine: "#DEDBD2", boundary: "#AAA69C",
      waterLabel: "#4F7EA6", poiText: "#7A7870", roadLabel: "#6B6A64", placeLabel: "#2E2D2A", transit: "#4F6E8C",
      halo: "#FFFFFF", relief: 0.5, shield: 0.7, pattern: 0.5
    },
    dark: {    // the same idea at night: dark graphite, dim green parks, deep blue water
      land: "#1C2026", resid: "#1F242A", park: "#1D3224", parkLine: "#223A2A", wood: "#1C2F22",
      ice: "#262B32", pitch: "#1F3427", hospital: "#2A2226", school: "#23262C", sand: "#28271F",
      aeroway: "#22262D", runway: "#2E333B", water: "#11293F",
      minor: "#2B3139", minorCasing: "#16191E", path: "#272C33", secondary: "#333A43", major: "#3A424D",
      motorway: "#434C58", majorCasing: "#14171C", rail: "#30363F",
      bldg: "#252A31", bldgLine: "#20242A", boundary: "#4A525E",
      waterLabel: "#6E97BD", poiText: "#8C949F", roadLabel: "#9AA3AE", placeLabel: "#E3E7EC", transit: "#8EA9C6",
      halo: "#1C2026", relief: 0.2, shield: 0.5, pattern: 0.08
    }
  };
  // Which colours one layer of the Liberty style gets from the palette (null = leave it as it is).
  function paintFor(l, c) {
    var id = l.id, v;
    if (l.type === "background") return { "background-color": c.land };
    if (l.type === "raster") return { "raster-opacity": c.relief };
    if (l.type === "fill-extrusion") return { "fill-extrusion-color": c.bldg };
    if (l.type === "symbol") {
      if (/shield/.test(id)) return { "icon-opacity": c.shield, "text-opacity": c.shield };   // road number signs: dimmer at night
      if (/arrow/.test(id)) return null;
      v = /^water/.test(id) ? c.waterLabel : /^label_/.test(id) ? c.placeLabel : /^highway-name/.test(id) ? c.roadLabel :
        /transit/.test(id) ? c.transit : c.poiText;
      return { "text-color": v, "text-halo-color": c.halo };
    }
    if (l.type === "fill") {
      if (id === "water") return { "fill-color": c.water };
      if (id === "building") return { "fill-color": c.bldg, "fill-outline-color": c.bldgLine };
      if (id === "park") return { "fill-color": c.park, "fill-outline-color": c.parkLine };
      v = {
        landuse_residential: c.resid, landcover_wood: c.wood, landcover_grass: c.park, landcover_ice: c.ice,
        landuse_pitch: c.pitch, landuse_track: c.pitch, landuse_cemetery: c.pitch, landuse_hospital: c.hospital,
        landuse_school: c.school, landcover_sand: c.sand, aeroway_fill: c.aeroway
      }[id];
      if (v) return { "fill-color": v };
      return l.paint && l.paint["fill-pattern"] ? { "fill-opacity": c.pattern } : null;   // hatched areas: faint at night
    }
    if (l.type === "line") {
      if (/^waterway/.test(id)) v = c.water;
      else if (id === "park_outline") v = c.parkLine;
      else if (/^aeroway/.test(id)) v = c.runway;
      else if (/^boundary/.test(id)) v = c.boundary;
      else if (/rail/.test(id)) v = c.rail;
      else if (/_casing$/.test(id)) v = /service_track|street|minor|path/.test(id) ? c.minorCasing : c.majorCasing;
      else if (/path_pedestrian/.test(id)) v = c.path;
      else if (/motorway/.test(id)) v = c.motorway;
      else if (/trunk_primary/.test(id)) v = c.major;
      else if (/secondary_tertiary|_link$/.test(id)) v = c.secondary;
      else if (/minor|street|service_track/.test(id)) v = c.minor;
      return v ? { "line-color": v } : null;
    }
    return null;
  }
  function paint(map, dark) {
    var c = PALETTE[dark ? "dark" : "light"];
    map.getStyle().layers.forEach(function (l) {
      var p = paintFor(l, c);
      if (!p) return;
      Object.keys(p).forEach(function (k) {
        try { map.setPaintProperty(l.id, k, p[k]); } catch (err) { /* a layer the style changed: skip it */ }
      });
    });
  }
  // Place and street names in the chosen language: the Russian or Uzbek name from OpenStreetMap
  // when the map has one, otherwise the local name. Road numbers stay as they are.
  function labels(map, code) {
    if (code === "en") return;
    var field = code === "ru"
      ? ["coalesce", ["get", "name:ru"], ["get", "name"], ["get", "name:latin"]]
      : ["coalesce", ["get", "name:uz"], ["get", "name:latin"], ["get", "name"]];
    map.getStyle().layers.forEach(function (l) {
      if (l.type !== "symbol" || !l.layout || !l.layout["text-field"]) return;
      if (JSON.stringify(l.layout["text-field"]).indexOf("name") === -1) return;
      try { map.setLayoutProperty(l.id, "text-field", field); } catch (err) { /* a layer the style changed: skip it */ }
    });
  }
  window.MAPSTYLE = { url: MAP_STYLE, paint: paint, labels: labels };
})();
