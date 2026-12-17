const { json, userFromRequest, env } = require("./_lib/ai-image");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const auth = await userFromRequest(req);
    const { url, anon } = env();
    let debitRow = null;

    if (auth) {
      // Authenticated credits are consumed by a SECURITY DEFINER RPC that
      // binds the debit to auth.uid(); no service-role key is required.
      const debit = await fetch(url + "/rest/v1/rpc/ai_image_consume_credit", {
        method: "POST",
        headers: {
          apikey: anon,
          Authorization: "Bearer " + auth.token,
          "Content-Type": "application/json"
        },
        body: "{}"
      });
      const data = await debit.json().catch(() => []);
      if (!debit.ok) return json(res, 500, { error: "Could not verify or consume your image credit." });
      debitRow = Array.isArray(data) ? data[0] : data;
    } else {
      const guestId = String(body.guestId || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(guestId)) {
        return json(res, 401, { error: "Please sign in to continue." });
      }

      // Guest quota is enforced atomically by the database RPC. The function
      // is narrowly granted to anon and caps each guest UUID at two images.
      const debit = await fetch(url + "/rest/v1/rpc/ai_image_consume_guest_credit", {
        method: "POST",
        headers: {
          apikey: anon,
          Authorization: "Bearer " + anon,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ p_guest_id: guestId })
      });
      const data = await debit.json().catch(() => []);
      if (!debit.ok) return json(res, 500, { error: "Could not verify or consume your free image allowance." });
      debitRow = Array.isArray(data) ? data[0] : data;
    }

    if (!debitRow || !debitRow.success) {
      return json(res, 402, { error: "Your free images or image credits have been used. Sign in or purchase credits to continue." });
    }
    return json(res, 200, {
      success: true,
      remaining: debitRow.remaining ?? null,
      account: Boolean(auth)
    });
  } catch (e) {
    return json(res, 500, { error: e.message || "Could not consume image credit." });
  }
};
