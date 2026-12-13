const { json, userFromRequest, db, razorpayAuth, safeEqual, crypto } = require("./_lib/ai-image");
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  try {
    const auth = await userFromRequest(req);
    if (!auth) return json(res, 401, { error: "Please sign in to continue." });
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const orderId = String(body.razorpay_order_id || "");
    const paymentId = String(body.razorpay_payment_id || "");
    const signature = String(body.razorpay_signature || "");
    if (!orderId || !paymentId || !signature) return json(res, 400, { error: "Payment details are incomplete." });
    const orders = await db("ai_image_orders?select=*&razorpay_order_id=eq." + encodeURIComponent(orderId) + "&user_id=eq." + encodeURIComponent(auth.user.id));
    const order = orders && orders[0];
    if (!order) return json(res, 404, { error: "Payment order not found." });
    if (order.status === "paid") return json(res, 200, { success: true, message: "Credits already added." });
    const rp = razorpayAuth();
    const expected = crypto.createHmac("sha256", rp.secret).update(orderId + "|" + paymentId).digest("hex");
    if (!safeEqual(expected, signature)) return json(res, 400, { error: "Payment signature could not be verified." });
    const pr = await fetch("https://api.razorpay.com/v1/payments/" + encodeURIComponent(paymentId), { headers: { Authorization: rp.header } });
    const payment = await pr.json();
    if (!pr.ok || payment.order_id !== orderId || payment.amount !== order.amount_paise || payment.currency !== "INR" || !["captured", "authorized"].includes(payment.status)) {
      return json(res, 400, { error: "Payment amount or status does not match this order." });
    }
    if (payment.status !== "captured") {
      const capture = await fetch("https://api.razorpay.com/v1/payments/" + encodeURIComponent(paymentId) + "/capture", { method: "POST", headers: { Authorization: rp.header, "Content-Type": "application/json" }, body: JSON.stringify({ amount: order.amount_paise, currency: "INR" }) });
      if (!capture.ok) return json(res, 400, { error: "Payment is not captured yet. Please contact support if money was deducted." });
    }
    const { url, anon } = require("./_lib/ai-image").env();
    const grant = await fetch(url + "/rest/v1/rpc/ai_image_grant_order", { method: "POST", headers: { apikey: anon, Authorization: "Bearer " + auth.token, "Content-Type": "application/json" }, body: JSON.stringify({ p_order_id: orderId, p_payment_id: paymentId }) });
    if (!grant.ok) return json(res, 500, { error: "Payment verified, but credits could not be added. Please contact support with payment ID " + paymentId });

    return json(res, 200, { success: true, credits: order.credits });
  } catch (e) {
    return json(res, 500, { error: e.message || "Could not verify payment." });
  }
};