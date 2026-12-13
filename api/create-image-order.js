const { json, userFromRequest, env, razorpayAuth, db } = require("./_lib/ai-image");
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
    const { url, anon } = env();
    const draft = await fetch(url + "/rest/v1/rpc/ai_image_create_order", {
      method: "POST",
      headers: { apikey: anon, Authorization: "Bearer " + auth.token, "Content-Type": "application/json" },
      body: JSON.stringify({ p_package_code: body.packageCode })
    });
    const draftRows = await draft.json();
    if (!draft.ok || !Array.isArray(draftRows) || !draftRows[0]) return json(res, 500, { error: "Could not prepare your image credit order." });
    const placeholder = draftRows[0].razorpay_order_id;
    const rp = razorpayAuth();
    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: rp.header, "Content-Type": "application/json" },
      body: JSON.stringify({ amount: pack.amount, currency: "INR", receipt: placeholder, notes: { user_id: auth.user.id, package_code: body.packageCode } })
    });
    const order = await response.json();
    if (!response.ok || !order.id) {
      await db("ai_image_orders?razorpay_order_id=eq." + encodeURIComponent(placeholder), { method: "PATCH", body: { status: "failed" } });
      return json(res, 502, { error: "Could not start Razorpay checkout." });
    }
    const linked = await fetch(url + "/rest/v1/rpc/ai_image_set_order_id", {
      method: "POST",
      headers: { apikey: anon, Authorization: "Bearer " + auth.token, "Content-Type": "application/json" },
      body: JSON.stringify({ p_placeholder: placeholder, p_real_order_id: order.id })
    });
    if (!linked.ok) return json(res, 500, { error: "Could not link payment order. Please contact support before retrying." });
    return json(res, 200, { orderId: order.id, amount: pack.amount, currency: "INR", keyId: rp.id, name: pack.name, credits: pack.credits });
  } catch (e) {
    return json(res, 500, { error: e.message || "Unable to create payment order." });
  }
};