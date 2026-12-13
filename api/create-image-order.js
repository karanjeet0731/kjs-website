const { json, userFromRequest, db, razorpayAuth } = require("./_lib/ai-image");
const PACKAGES = {
  starter: { credits: 10, amount: 9900, name: "Starter · 10 images" },
  creator: { credits: 30, amount: 24900, name: "Creator · 30 images" },
  studio: { credits: 100, amount: 69900, name: "Studio · 100 images" }
};
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  try {
    const auth = await userFromRequest(req);
    if (!auth) return json(res, 401, { error: "Please sign in to continue." });
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const pack = PACKAGES[body.packageCode];
    if (!pack) return json(res, 400, { error: "Choose a valid image credit pack." });
    const rp = razorpayAuth();
    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: rp.header, "Content-Type": "application/json" },
      body: JSON.stringify({ amount: pack.amount, currency: "INR", receipt: "kjs_" + require("crypto").randomUUID().replace(/-/g, "").slice(0, 20), notes: { user_id: auth.user.id, package_code: body.packageCode } })
    });
    const order = await response.json();
    if (!response.ok || !order.id) return json(res, 502, { error: "Could not start Razorpay checkout." });
    await db("ai_image_orders", { method: "POST", body: { user_id: auth.user.id, razorpay_order_id: order.id, package_code: body.packageCode, credits: pack.credits, amount_paise: pack.amount, status: "created" } });
    return json(res, 200, { orderId: order.id, amount: pack.amount, currency: "INR", keyId: rp.id, name: pack.name, credits: pack.credits });
  } catch (e) {
    return json(res, 500, { error: e.message || "Unable to create payment order." });
  }
};