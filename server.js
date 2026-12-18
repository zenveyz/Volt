/* ==========================================================
   Volt server: website + station database + driver reports.

   Start:        node server.js          (or: npm start)
   Open:         http://localhost:3000            (full website)
                 http://localhost:3000/mobile/    (mobile website)
   Stop:         Ctrl + C
   Reload the station list from data/stations.json:
                 node server.js --seed   (or: npm run seed)

   Uses only what is built into Node (v22.13+ / v24): no installs.
   The database is one file: data/volt.db
   ========================================================== */
"use strict";

const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const { checkInitData } = require("./telegram-auth");   // Telegram Mini App sign-in check

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";   // 0.0.0.0 = phones on the same Wi-Fi can open it too
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, "volt.db");
const SEED_FILE = path.join(DATA_DIR, "stations.json");

const CONNECTORS = {
  gbt:     { name: "GB/T",    current: "DC", note: "DC fast · Chinese standard" },
  ccs2:    { name: "CCS2",    current: "DC", note: "DC fast · European standard" },
  type2:   { name: "Type 2",  current: "AC", note: "AC · slower, good while parked" },
  chademo: { name: "CHAdeMO", current: "DC", note: "DC · Japanese standard" }
};
const STATES = ["free", "busy", "off"];
const REPORTS = ["ok", "busy", "broken"];
const DAY = 24 * 60 * 60 * 1000;

/* ---------- Database ---------- */
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_FILE);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS stations (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    short      TEXT NOT NULL,
    network    TEXT NOT NULL DEFAULT '',
    district   TEXT NOT NULL DEFAULT '',
    address    TEXT NOT NULL DEFAULT '',
    lat        REAL NOT NULL,
    lng        REAL NOT NULL,
    hours      TEXT NOT NULL DEFAULT '',
    amenities  TEXT NOT NULL DEFAULT '[]',
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS connectors (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    type       TEXT NOT NULL,
    kw         REAL NOT NULL,
    state      TEXT NOT NULL DEFAULT 'free',
    eta        INTEGER,
    bay        INTEGER
  );
  CREATE TABLE IF NOT EXISTS reports (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    status     TEXT NOT NULL CHECK (status IN ('ok', 'busy', 'broken')),
    client     TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS reports_by_station ON reports (station_id, created_at);
`);

function checkStation(s, i) {
  const where = `stations.json, station #${i + 1}`;
  if (!s || typeof s.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(s.id)) throw new Error(`${where}: "id" must be lowercase letters, digits or "-"`);
  if (!s.name || typeof s.lat !== "number" || typeof s.lng !== "number") throw new Error(`${where} (${s.id}): needs "name", "lat" and "lng"`);
  if (!Array.isArray(s.connectors) || !s.connectors.length) throw new Error(`${where} (${s.id}): needs at least one connector`);
  s.connectors.forEach((c, j) => {
    if (!CONNECTORS[c.type]) throw new Error(`${where} (${s.id}), connector ${j + 1}: type must be one of ${Object.keys(CONNECTORS).join(", ")}`);
    if (!STATES.includes(c.state)) throw new Error(`${where} (${s.id}), connector ${j + 1}: state must be one of ${STATES.join(", ")}`);
    if (typeof c.kw !== "number") throw new Error(`${where} (${s.id}), connector ${j + 1}: "kw" must be a number`);
  });
}

// Loads data/stations.json into the database. Reports for stations that still exist are kept.
function seed() {
  const list = JSON.parse(fs.readFileSync(SEED_FILE, "utf8"));
  if (!Array.isArray(list)) throw new Error("stations.json must be a list of stations");
  list.forEach(checkStation);

  const upsert = db.prepare(`
    INSERT INTO stations (id, name, short, network, district, address, lat, lng, hours, amenities, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name, short = excluded.short, network = excluded.network, district = excluded.district,
      address = excluded.address, lat = excluded.lat, lng = excluded.lng, hours = excluded.hours,
      amenities = excluded.amenities, updated_at = excluded.updated_at`);
  const clearConnectors = db.prepare("DELETE FROM connectors WHERE station_id = ?");
  const addConnector = db.prepare("INSERT INTO connectors (station_id, type, kw, state, eta, bay) VALUES (?, ?, ?, ?, ?, ?)");

  db.exec("BEGIN");
  try {
    const now = Date.now();
    for (const s of list) {
      upsert.run(s.id, s.name, s.short || s.name, s.network || "", s.district || "", s.address || "",
        s.lat, s.lng, s.hours || "", JSON.stringify(s.amenities || []), now);
      clearConnectors.run(s.id);
      for (const c of s.connectors) {
        addConnector.run(s.id, c.type, c.kw, c.state, c.eta == null ? null : c.eta, c.bay == null ? null : c.bay);
      }
    }
    const ids = list.map((s) => s.id);
    db.prepare(`DELETE FROM stations WHERE id NOT IN (${ids.map(() => "?").join(", ")})`).run(...ids);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return list.length;
}

const countStations = db.prepare("SELECT COUNT(*) AS n FROM stations");
if (process.argv.includes("--seed")) {
  console.log(`Loaded ${seed()} stations from data/stations.json into data/volt.db`);
  db.close();
  process.exit(0);
}
if (countStations.get().n === 0) {
  console.log(`First start: loaded ${seed()} stations from data/stations.json`);
}

/* ---------- Reading stations ---------- */
const selectStations = db.prepare(`
  SELECT s.*,
    (SELECT status FROM reports r WHERE r.station_id = s.id ORDER BY created_at DESC, id DESC LIMIT 1) AS last_status,
    (SELECT MAX(created_at) FROM reports r WHERE r.station_id = s.id) AS last_at,
    (SELECT COUNT(DISTINCT client) FROM reports r WHERE r.station_id = s.id AND created_at > ?) AS drivers
  FROM stations s
  ORDER BY s.name`);
const selectStation = db.prepare(`
  SELECT s.*,
    (SELECT status FROM reports r WHERE r.station_id = s.id ORDER BY created_at DESC, id DESC LIMIT 1) AS last_status,
    (SELECT MAX(created_at) FROM reports r WHERE r.station_id = s.id) AS last_at,
    (SELECT COUNT(DISTINCT client) FROM reports r WHERE r.station_id = s.id AND created_at > ?) AS drivers
  FROM stations s
  WHERE s.id = ?`);
const selectConnectors = db.prepare("SELECT station_id, type, kw, state, eta, bay FROM connectors ORDER BY station_id, id");
const selectConnectorsFor = db.prepare("SELECT type, kw, state, eta, bay FROM connectors WHERE station_id = ? ORDER BY id");

function toStation(row, connectors) {
  const now = Date.now();
  return {
    id: row.id,
    name: row.name,
    short: row.short,
    network: row.network,
    district: row.district,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    hours: row.hours,
    amenities: JSON.parse(row.amenities || "[]"),
    connectors: connectors.map((c) => {
      const out = { type: c.type, kw: c.kw, state: c.state };
      if (c.eta != null) out.eta = c.eta;
      if (c.bay != null) out.bay = c.bay;
      return out;
    }),
    verifiedMin: row.last_at ? Math.max(0, Math.floor((now - row.last_at) / 60000)) : null,
    verifiedBy: row.drivers || 0,
    lastReport: row.last_status || null
  };
}

function allStations() {
  const byStation = {};
  for (const c of selectConnectors.all()) (byStation[c.station_id] = byStation[c.station_id] || []).push(c);
  return selectStations.all(Date.now() - DAY).map((row) => toStation(row, byStation[row.id] || []));
}
function oneStation(id) {
  const row = selectStation.get(Date.now() - DAY, id);
  return row ? toStation(row, selectConnectorsFor.all(id)) : null;
}

/* ---------- Driver reports ---------- */
const insertReport = db.prepare("INSERT INTO reports (station_id, status, client, created_at) VALUES (?, ?, ?, ?)");
const lastReportBy = db.prepare("SELECT MAX(created_at) AS at FROM reports WHERE station_id = ? AND client = ?");
const REPEAT_WAIT = 5 * 60 * 1000;     // one report per station per driver every 5 minutes
const IP_LIMIT = 30;                   // at most 30 reports per hour from one address
const ipHits = new Map();              // kept in memory only, never stored

function ipAllowed(ip) {
  const now = Date.now();
  const hits = (ipHits.get(ip) || []).filter((t) => now - t < 60 * 60 * 1000);
  if (hits.length >= IP_LIMIT) { ipHits.set(ip, hits); return false; }
  hits.push(now);
  ipHits.set(ip, hits);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, hits] of ipHits) if (!hits.some((t) => now - t < 60 * 60 * 1000)) ipHits.delete(ip);
}, 10 * 60 * 1000).unref();

/* ---------- Pay from another phone (demo) ----------
   The top-up page asks for a payment request and shows its link as a QR code. Another phone opens the
   link (pay.html) and pays; the first phone asks every 2 seconds until it sees "paid".
   Kept in memory only, so a restart forgets them. No real money moves: a real version would create a
   Payme / Click invoice here and mark it paid when the provider calls back. */
const PAY_TTL = 15 * 60 * 1000;                 // a payment link works for 15 minutes
const PAY_METHODS = ["Payme", "Click", "Apple Pay"];
const PAY_MAX_OPEN = 500;
const payRequests = new Map();
function payView(p) {
  const status = p.status === "waiting" && Date.now() > p.expiresAt ? "expired" : p.status;
  return { id: p.id, amount: p.amount, status, method: p.method, expiresAt: p.expiresAt };
}
setInterval(() => {
  const now = Date.now();
  for (const [id, p] of payRequests) if (now - p.expiresAt > PAY_TTL) payRequests.delete(id);
}, 5 * 60 * 1000).unref();
// This computer's address on the Wi-Fi, so a QR code made on "localhost" still opens on a phone.
function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) if (net.family === "IPv4" && !net.internal) return net.address;
  }
  return null;
}

/* ---------- HTTP helpers ---------- */
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8"
};
// Never served to the browser.
const HIDDEN = ["server.js", "package.json", "package-lock.json", "node_modules", "data", ".claude", ".git"];

function headers(type, extra) {
  return Object.assign({
    "Content-Type": type,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin"
  }, extra || {});
}
function sendJSON(res, status, body) {
  res.writeHead(status, headers("application/json; charset=utf-8", { "Cache-Control": "no-store" }));
  res.end(JSON.stringify(body));
}
function readJSON(req) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json/i.test(req.headers["content-type"] || "")) return reject(Object.assign(new Error("Send JSON"), { status: 415 }));
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 4096) { reject(Object.assign(new Error("Request too large"), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch (e) { reject(Object.assign(new Error("Invalid JSON"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

/* ---------- API ---------- */
async function handleApi(req, res, urlPath) {
  if (urlPath === "/api/health" && req.method === "GET") {
    return sendJSON(res, 200, { ok: true, stations: countStations.get().n });
  }
  if (urlPath === "/api/stations" && req.method === "GET") {
    return sendJSON(res, 200, { stations: allStations(), serverTime: Date.now() });
  }
  let m = urlPath.match(/^\/api\/stations\/([a-z0-9-]{1,40})$/);
  if (m && req.method === "GET") {
    const station = oneStation(m[1]);
    return station ? sendJSON(res, 200, { station }) : sendJSON(res, 404, { error: "Station not found" });
  }
  m = urlPath.match(/^\/api\/stations\/([a-z0-9-]{1,40})\/reports$/);
  if (m && req.method === "POST") {
    const id = m[1];
    if (!oneStation(id)) return sendJSON(res, 404, { error: "Station not found" });
    let body;
    try { body = await readJSON(req); }
    catch (err) { return sendJSON(res, err.status || 400, { error: err.message }); }
    const status = body.status;
    const client = body.client;
    if (!REPORTS.includes(status)) return sendJSON(res, 400, { error: "status must be ok, busy or broken" });
    if (typeof client !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(client)) return sendJSON(res, 400, { error: "Missing client id" });

    const last = lastReportBy.get(id, client).at;
    if (last && Date.now() - last < REPEAT_WAIT) {
      return sendJSON(res, 429, { error: "You already reported this station a few minutes ago. Thanks!" });
    }
    if (!ipAllowed(req.socket.remoteAddress || "unknown")) {
      return sendJSON(res, 429, { error: "Too many reports from this network. Please try again later." });
    }
    insertReport.run(id, status, client, Date.now());
    console.log(`${new Date().toLocaleTimeString()}  report: ${id} → ${status}`);
    return sendJSON(res, 201, { station: oneStation(id) });
  }

  // Telegram Mini App sign-in: is this initData really from Telegram? Needs TELEGRAM_BOT_TOKEN (the bot's
  // token from @BotFather) in the environment; it never leaves this server. Always answers 200 with ok true/false.
  if (urlPath === "/api/telegram/verify" && req.method === "POST") {
    let body;
    try { body = await readJSON(req); }
    catch (err) { return sendJSON(res, err.status || 400, { error: err.message }); }
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return sendJSON(res, 200, { ok: false, reason: "no-token" });
    return sendJSON(res, 200, checkInitData(String(body.initData || ""), token));
  }

  if (urlPath === "/api/pay-requests" && req.method === "POST") {
    let body;
    try { body = await readJSON(req); }
    catch (err) { return sendJSON(res, err.status || 400, { error: err.message }); }
    const amount = Number(body.amount);
    if (!Number.isInteger(amount) || amount < 1000 || amount > 10000000) {
      return sendJSON(res, 400, { error: "The amount must be from 1 000 to 10 000 000 so'm" });
    }
    const now = Date.now();
    for (const [key, p] of payRequests) if (now > p.expiresAt) payRequests.delete(key);
    if (payRequests.size >= PAY_MAX_OPEN) return sendJSON(res, 429, { error: "Too many open payment links. Please try again in a few minutes." });
    const p = { id: crypto.randomBytes(6).toString("base64url"), amount, status: "waiting", method: null, createdAt: now, expiresAt: now + PAY_TTL };
    payRequests.set(p.id, p);
    const lan = HOST === "0.0.0.0" ? lanAddress() : null;
    return sendJSON(res, 201, Object.assign(payView(p), { lanBase: lan ? `http://${lan}:${PORT}` : null }));
  }
  m = urlPath.match(/^\/api\/pay-requests\/([A-Za-z0-9_-]{8})$/);
  if (m && req.method === "GET") {
    const p = payRequests.get(m[1]);
    return p ? sendJSON(res, 200, payView(p)) : sendJSON(res, 404, { error: "This payment link doesn't exist" });
  }
  m = urlPath.match(/^\/api\/pay-requests\/([A-Za-z0-9_-]{8})\/pay$/);
  if (m && req.method === "POST") {
    const p = payRequests.get(m[1]);
    if (!p) return sendJSON(res, 404, { error: "This payment link doesn't exist" });
    let body;
    try { body = await readJSON(req); }
    catch (err) { return sendJSON(res, err.status || 400, { error: err.message }); }
    if (!PAY_METHODS.includes(body.method)) return sendJSON(res, 400, { error: "method must be Payme, Click or Apple Pay" });
    const status = payView(p).status;
    if (status !== "waiting") return sendJSON(res, 409, { error: status === "paid" ? "This top-up is already paid" : "This payment link has expired" });
    p.status = "paid";
    p.method = body.method;
    console.log(`${new Date().toLocaleTimeString()}  paid from another phone: ${p.amount} so'm via ${p.method}`);
    return sendJSON(res, 200, payView(p));
  }
  return sendJSON(res, 404, { error: "Unknown API address" });
}

// js/data.js is built from the database, so every page gets live stations.
// (The js/data.js file on disk is only used when a page is opened without the server.)
function sendDataJs(res) {
  const body = "/* Generated by server.js from the database at " + new Date().toISOString() + " */\n" +
    "window.CONNECTORS = " + JSON.stringify(CONNECTORS) + ";\n" +
    "window.STATIONS = " + JSON.stringify(allStations()) + ";\n" +
    "window.VOLT_SERVER = true;\n";
  res.writeHead(200, headers("text/javascript; charset=utf-8", { "Cache-Control": "no-store" }));
  res.end(body);
}

/* ---------- Static files ---------- */
function serveFile(req, res, urlPath) {
  if (urlPath.endsWith("/")) urlPath += "index.html";
  const filePath = path.normalize(path.join(ROOT, urlPath));
  const relative = path.relative(ROOT, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    res.writeHead(403, headers("text/plain; charset=utf-8"));
    return res.end("Forbidden");
  }
  if (HIDDEN.includes(relative.split(path.sep)[0])) return notFound(res);

  fs.stat(filePath, (err, stat) => {
    if (!err && stat.isDirectory()) {             // /mobile → /mobile/
      res.writeHead(301, { Location: urlPath + "/" });
      return res.end();
    }
    if (err || !stat.isFile()) return notFound(res);
    const type = TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, headers(type, { "Content-Length": stat.size }));
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}
function notFound(res) {
  res.writeHead(404, headers("text/html; charset=utf-8"));
  res.end("<!doctype html><meta charset=utf-8><title>Not found</title>" +
    "<p style=\"font-family:system-ui;padding:40px\">Page not found. <a href=\"/\">Go to the home page</a></p>");
}

/* ---------- Server ---------- */
const server = http.createServer(async (req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch (e) {
    return sendJSON(res, 400, { error: "Bad address" });
  }

  try {
    if (urlPath.startsWith("/api/")) return await handleApi(req, res, urlPath);
    if (req.method !== "GET" && req.method !== "HEAD") return sendJSON(res, 405, { error: "Method not allowed" });
    if (urlPath === "/js/data.js") return sendDataJs(res);
    return serveFile(req, res, urlPath);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJSON(res, 500, { error: "Server error" });
    else res.end();
  }
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Stop the other server (Ctrl + C in its window), or use another port:`);
    console.error("  PowerShell:  $env:PORT=3001; node server.js");
  } else {
    console.error(err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Volt is running with ${countStations.get().n} stations in the database.`);
  console.log(`  Website:         http://localhost:${PORT}`);
  console.log(`  Mobile website:  http://localhost:${PORT}/mobile/`);
  if (HOST === "0.0.0.0") {
    for (const list of Object.values(os.networkInterfaces())) {
      for (const net of list || []) {
        if (net.family === "IPv4" && !net.internal) console.log(`  On your phone (same Wi-Fi):  http://${net.address}:${PORT}/mobile/`);
      }
    }
  }
  console.log("Press Ctrl + C to stop.");
});

function shutdown() {
  server.close();
  try { db.close(); } catch (e) { /* already closed */ }
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
