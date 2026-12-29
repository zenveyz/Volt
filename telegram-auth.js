/* ==========================================================
   Telegram sign-in check (used by server.js → POST /api/telegram/verify).

   When Kosmic opens as a Telegram Mini App, Telegram gives the page "initData": the user (id, name,
   username, photo) plus a signature made with the bot's token. Only the server knows that token
   (set TELEGRAM_BOT_TOKEN when starting it), so only the server can tell real data from fake.
   How Telegram signs it: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app

     checkInitData(initData, token)
       → { ok: true, user: { id, first_name, last_name, username, photo_url } }
       → { ok: false, reason: "bad-data" | "bad-signature" | "expired" | "no-user" }
   ========================================================== */
"use strict";

const crypto = require("crypto");
const MAX_AGE_SECONDS = 24 * 60 * 60;          // older sign-ins must open the app from Telegram again

function checkInitData(initData, token, nowMs) {
  if (typeof initData !== "string" || !initData || initData.length > 4096) return { ok: false, reason: "bad-data" };
  const params = new URLSearchParams(initData);
  const hash = params.get("hash") || "";
  if (!/^[a-f0-9]{64}$/.test(hash)) return { ok: false, reason: "bad-data" };
  params.delete("hash");

  // Every other field as "key=value", sorted by key, one per line; signed with a key made from the bot token.
  const check = [...params.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([k, v]) => k + "=" + v).join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(token).digest();
  const mine = crypto.createHmac("sha256", secret).update(check).digest();
  if (!crypto.timingSafeEqual(mine, Buffer.from(hash, "hex"))) return { ok: false, reason: "bad-signature" };

  const age = (nowMs || Date.now()) / 1000 - Number(params.get("auth_date"));
  if (!(age > -300 && age < MAX_AGE_SECONDS)) return { ok: false, reason: "expired" };

  let user = null;
  try { user = JSON.parse(params.get("user") || "null"); } catch (e) { user = null; }
  if (!user || typeof user.id !== "number") return { ok: false, reason: "no-user" };
  return {
    ok: true,
    user: {
      id: user.id,
      first_name: String(user.first_name || ""),
      last_name: String(user.last_name || ""),
      username: String(user.username || ""),
      photo_url: /^https:\/\//.test(user.photo_url || "") ? user.photo_url : ""
    }
  };
}

module.exports = { checkInitData };
