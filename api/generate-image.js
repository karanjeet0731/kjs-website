const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const { json, userFromRequest, env } = require("./_lib/ai-image");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const cloudflareToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !cloudflareToken) return json(res, 500, { error: "Image generation service is not configured." });

  let charged = false;
  let auth = null;
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const style = typeof body.style === "string" ? body.style.trim() : "";
    if (!prompt) return json(res, 400, { error: "Please enter an image prompt." });
    if (prompt.length > 1800) return json(res, 400, { error: "Prompt must be 1,800 characters or fewer." });

    auth = await userFromRequest(req);
    let debitRow = null;
    if (auth) {
      const { url, anon } = env();
      const debit = await fetch(url + "/rest/v1/rpc/ai_image_consume_credit", { method: "POST", headers: { apikey: anon, Authorization: "Bearer " + auth.token, "Content-Type": "application/json" }, body: "{}" });
      const debitData = await debit.json().catch(() => []);
      debitRow = Array.isArray(debitData) ? debitData[0] : debitData;
    } else {
      const guestId = String(body.guestId || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(guestId)) return json(res, 401, { error: "Please sign in to continue." });
      const { url, anon } = env();
      const guestDebit = await fetch(url + "/rest/v1/rpc/ai_image_consume_guest_credit", {
        method: "POST",
        headers: { apikey: anon, Authorization: "Bearer " + anon, "Content-Type": "application/json" },
        body: JSON.stringify({ p_guest_id: guestId })
      });
      if (!guestDebit.ok) throw new Error("Unable to check free image allowance. Please try again.");
      const guestRows = await guestDebit.json().catch(() => []);
      debitRow = Array.isArray(guestRows) ? guestRows[0] : guestRows;
    }
    if (!debitRow || !debitRow.success) return json(res, 402, { error: "Your 2 free images are used. Sign in or create an account to buy more credits." });
    charged = true;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    let upstream;
    try {
      upstream = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`, {
        method: "POST", signal: controller.signal,
        headers: { Authorization: "Bearer " + cloudflareToken, "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: style ? `${prompt}, ${style} style` : prompt, steps: 4 })
      });
    } finally { clearTimeout(timeout); }
    const data = await upstream.json().catch(() => ({}));
    const image = data && data.result && data.result.image;
    if (!upstream.ok || !image) throw new Error((data && data.errors && data.errors[0] && data.errors[0].message) || "The image model could not generate an image. Please try again.");
    return json(res, 200, { image: `data:image/jpeg;base64,${image}`, model: "FLUX.1 Schnell", remaining: debitRow.remaining });
  } catch (error) {
    if (charged && auth) {
      try { const { url, anon } = env(); await fetch(url + "/rest/v1/rpc/ai_image_refund_credit", { method: "POST", headers: { apikey: anon, Authorization: "Bearer " + auth.token, "Content-Type": "application/json" }, body: "{}" }); } catch (_) {}
    }
    const timeout = error && error.name === "AbortError";
    return json(res, timeout ? 504 : 500, { error: timeout ? "Image generation timed out. Your credit was returned." : (error.message || "Image generation failed. Your credit was returned.") });
  }
};