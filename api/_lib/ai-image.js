const crypto = require("crypto");

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(body));
}
function env() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const anon = process.env.SUPABASE_ANON_KEY || "";
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !anon) throw new Error("Supabase configuration is missing.");
  return { url, anon, service };
}
async function userFromRequest(req) {
  const { url, anon } = env();
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7);
  const r = await fetch(url + "/auth/v1/user", { headers: { apikey: anon, Authorization: "Bearer " + token } });
  if (!r.ok) return null;
  const user = await r.json();
  return user && user.id ? { user, token } : null;
}
async function db(path, options = {}) {
  const { url } = env();
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!service) throw new Error("Supabase server key is not configured.");
  const r = await fetch(url + "/rest/v1/" + path, {
    method: options.method || "GET",
    headers: {
      apikey: service,
      Authorization: "Bearer " + service,
      "Content-Type": "application/json",
      Prefer: options.prefer || "return=representation",
      ...(options.headers || {})
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  const raw = await r.text();
  let data; try { data = raw ? JSON.parse(raw) : null; } catch (_) { data = raw; }
  if (!r.ok) throw new Error((data && data.message) || "Database request failed.");
  return data;
}
function razorpayAuth() {
  const id = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!id || !secret) throw new Error("Razorpay is not configured yet.");
  return { id, secret, header: "Basic " + Buffer.from(id + ":" + secret).toString("base64") };
}
function safeEqual(a, b) {
  const aa = Buffer.from(String(a || ""));
  const bb = Buffer.from(String(b || ""));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
module.exports = { json, env, userFromRequest, db, razorpayAuth, safeEqual, crypto };