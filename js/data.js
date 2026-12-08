/* ==========================================================
   EXAMPLE DATA — not real chargers.
   Coordinates are rough district centres in Tashkent so the map
   has something to show. Replace this list with your real stations
   (later this will come from your database / API).
   Connector state: "free" | "busy" | "off". eta = minutes until free.
   ========================================================== */

window.CONNECTORS = {
  gbt:     { name: "GB/T",    current: "DC", note: "DC fast · Chinese standard" },
  ccs2:    { name: "CCS2",    current: "DC", note: "DC fast · European standard" },
  type2:   { name: "Type 2",  current: "AC", note: "AC · slower, good while parked" },
  chademo: { name: "CHAdeMO", current: "DC", note: "DC · Japanese standard" }
};

window.STATIONS = [
  {
    id: "city",
    name: "Tashkent City Hub",
    short: "Tashkent City",
    district: "Shaykhontohur",
    address: "[Street address], Shaykhontohur",
    lat: 41.3160, lng: 69.2480,
    hours: "Open 24/7",
    verifiedMin: 6, verifiedBy: 3,
    amenities: ["Café", "Restroom", "Prayer room", "Shaded parking"],
    connectors: [
      { type: "gbt", kw: 120, state: "free", bay: 2 },
      { type: "ccs2", kw: 120, state: "busy", eta: 25, bay: 1 },
      { type: "type2", kw: 22, state: "free", bay: 3 },
      { type: "chademo", kw: 50, state: "off", bay: 4 }
    ]
  },
  {
    id: "mirzo",
    name: "Mirzo Ulug'bek Center",
    short: "Mirzo Ulug'bek",
    district: "Mirzo Ulug'bek",
    address: "[Street address], Mirzo Ulug'bek",
    lat: 41.3380, lng: 69.3340,
    hours: "08:00–23:00",
    verifiedMin: 25, verifiedBy: 2,
    amenities: ["Parking", "Café"],
    connectors: [
      { type: "gbt", kw: 60, state: "free", bay: 1 },
      { type: "type2", kw: 22, state: "busy", eta: 40, bay: 2 }
    ]
  },
  {
    id: "yunus",
    name: "Yunusobod Hub",
    short: "Yunusobod",
    district: "Yunusobod",
    address: "[Street address], Yunusobod",
    lat: 41.3650, lng: 69.2870,
    hours: "10:00–22:00",
    verifiedMin: 12, verifiedBy: 4,
    amenities: ["Shopping", "Food court", "Restroom"],
    connectors: [
      { type: "gbt", kw: 60, state: "busy", eta: 20, bay: 1 },
      { type: "gbt", kw: 60, state: "busy", eta: 35, bay: 2 }
    ]
  },
  {
    id: "yakka",
    name: "Yakkasaroy Plaza",
    short: "Yakkasaroy",
    district: "Yakkasaroy",
    address: "[Street address], Yakkasaroy",
    lat: 41.2930, lng: 69.2600,
    hours: "07:00–00:00",
    verifiedMin: 9, verifiedBy: 2,
    amenities: ["Café", "Restroom"],
    connectors: [
      { type: "gbt", kw: 60, state: "free", bay: 1 },
      { type: "ccs2", kw: 60, state: "free", bay: 2 }
    ]
  },
  {
    id: "chil",
    name: "Chilonzor Park",
    short: "Chilonzor",
    district: "Chilonzor",
    address: "[Street address], Chilonzor",
    lat: 41.2850, lng: 69.2040,
    hours: "Open 24/7",
    verifiedMin: 120, verifiedBy: 1,
    amenities: ["Park", "Parking"],
    connectors: [
      { type: "ccs2", kw: 50, state: "off", bay: 1 },
      { type: "type2", kw: 22, state: "off", bay: 2 }
    ]
  },
  {
    id: "sergeli",
    name: "Sergeli Highway Stop",
    short: "Sergeli",
    district: "Sergeli",
    address: "[Street address], Sergeli",
    lat: 41.2270, lng: 69.2190,
    hours: "Open 24/7",
    verifiedMin: 40, verifiedBy: 2,
    amenities: ["Shop", "Restroom", "Parking"],
    connectors: [
      { type: "gbt", kw: 120, state: "busy", eta: 15, bay: 1 },
      { type: "ccs2", kw: 120, state: "free", bay: 2 }
    ]
  }
];
