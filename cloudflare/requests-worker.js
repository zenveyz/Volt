/* Requests from station owners and cafés → your Telegram.
   A Cloudflare Worker: the forms (partner.html and the app's "For station owners") send a request here,
   and the Worker passes it on through your Telegram bot. The bot's token is kept in Cloudflare only,
   never in the website's code. How to switch it on: README, "Requests from station owners".

   Secrets (Worker → Settings → Variables and Secrets):
     BOT_TOKEN  the token from @BotFather
     CHAT_ID    where to send the requests (open the Worker's address without it to see yours) */

const ORIGINS = ["https://kosmic.uz", "https://www.kosmic.uz", "https://zenveyz.github.io", "http://localhost:3000"];
const FIELDS = [
  ["company", "Компания", 60], ["name", "Имя", 60], ["phone", "Телефон", 25], ["district", "Район", 40],
  ["size", "Зарядок", 10], ["types", "Типы", 60], ["message", "Комментарий", 500], ["source", "Откуда", 20]
];
const MAX_BODY = 4000;            // bytes
const LIMIT = 5, WINDOW = 3600e3; // requests from one address per hour (each Cloudflare server counts its own)
const seen = new Map();

function reply(status, body, origin) {
  const headers = { "Content-Type": "application/json; charset=utf-8", "Vary": "Origin" };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return new Response(JSON.stringify(body), { status, headers });
}
function tooMany(ip) {
  const now = Date.now(), times = (seen.get(ip) || []).filter((t) => now - t < WINDOW);
  if (seen.size > 5000) seen.clear();
  if (times.length >= LIMIT) return true;
  times.push(now);
  seen.set(ip, times);
  return false;
}
// One line of plain text, no longer than max.
function clean(value, max) {
  return String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
}
function telegram(env, method, data) {
  return fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/" + method, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data || {})
  }).then((r) => r.json());
}

// Opening the Worker's address in a browser tells you what is left to set up.
async function setupPage(env) {
  let text = "Готово: заявки приходят в Telegram.";
  if (!env.BOT_TOKEN) text = "Шаг 1. Добавьте секрет BOT_TOKEN (токен от @BotFather).";
  else if (!env.CHAT_ID) {
    const res = await telegram(env, "getUpdates").catch(() => null);
    const ids = [...new Set(((res && res.result) || []).map((u) => u.message && u.message.chat && u.message.chat.id).filter(Boolean))];
    text = !res || !res.ok ? "Telegram не принял токен. Проверьте BOT_TOKEN."
      : ids.length ? "Шаг 2. Добавьте секрет CHAT_ID со значением: " + ids.join(" или ")
      : "Шаг 2. Напишите своему боту в Telegram любое сообщение и обновите эту страницу.";
  }
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export default {
  async fetch(request, env) {
    const from = request.headers.get("Origin"), origin = ORIGINS.includes(from) ? from : "";
    if (request.method === "GET") return setupPage(env);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: origin ? 204 : 403, headers: origin ? {
        "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST",
        "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", "Vary": "Origin"
      } : {} });
    }
    if (request.method !== "POST") return reply(405, { error: "method" }, origin);
    if (!origin) return reply(403, { error: "origin" });
    if (!env.BOT_TOKEN || !env.CHAT_ID) return reply(503, { error: "not-connected" }, origin);

    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply(413, { error: "too-long" }, origin);
    let data;
    try { data = JSON.parse(raw); } catch (e) { return reply(400, { error: "json" }, origin); }
    if (!data || typeof data !== "object") return reply(400, { error: "json" }, origin);
    if (data.website) return reply(200, { ok: true }, origin);   // a hidden field people never see: only bots fill it in
    if (!clean(data.company, 60) || !clean(data.name, 60) || clean(data.phone, 25).replace(/\D/g, "").length < 9) {
      return reply(400, { error: "fields" }, origin);
    }
    if (tooMany(request.headers.get("CF-Connecting-IP") || "?")) return reply(429, { error: "too-many" }, origin);

    const lines = FIELDS.map(([key, label, max]) => [label, clean(data[key], max)]).filter((l) => l[1]).map((l) => l[0] + ": " + l[1]);
    const sent = await telegram(env, "sendMessage", { chat_id: env.CHAT_ID, text: (data.kind === "cafe" ? "☕ Новая заявка от кафе" : "⚡ Новая заявка от владельца станции") + "\n\n" + lines.join("\n") }).catch(() => null);
    return sent && sent.ok ? reply(200, { ok: true }, origin) : reply(502, { error: "telegram" }, origin);
  }
};
