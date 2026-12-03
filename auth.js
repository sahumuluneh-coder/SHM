import crypto from "node:crypto";
import { upsertUser } from "./db.js";

export function telegramAuth(req, res, next) {
  if (process.env.NODE_ENV !== "production" && process.env.ALLOW_DEV_AUTH === "true") {
    const id = req.header("x-dev-telegram-id") || "999999";
    req.user = upsertUser({ id, first_name: "Local tester", username: "local_test" });
    return next();
  }

  const initData = req.header("x-telegram-init-data");
  const botToken = process.env.BOT_TOKEN;
  if (!initData || !botToken) return res.status(401).json({ error: "Telegram authentication required" });

  try {
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");
    if (!hash) throw new Error("Missing hash");
    params.delete("hash");
    const dataCheckString = [...params.entries()].sort(([a],[b])=>a.localeCompare(b))
      .map(([k,v])=>`${k}=${v}`).join("\n");
    const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
    const expected = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
    const a = Buffer.from(hash, "hex"), b = Buffer.from(expected, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a,b)) throw new Error("Invalid signature");
    const authDate = Number(params.get("auth_date"));
    if (!authDate || Math.abs(Date.now()/1000 - authDate) > 86400) throw new Error("Expired initData");
    const user = JSON.parse(params.get("user") || "null");
    if (!user?.id) throw new Error("Missing Telegram user");
    req.user = upsertUser(user);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired Telegram session" });
  }
}
