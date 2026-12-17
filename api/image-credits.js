const { json, userFromRequest, env } = require("./_lib/ai-image");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  try {
    const auth = await userFromRequest(req);
    if (!auth) return json(res, 401, { error: "Please sign in." });
    const { url, anon } = env();
    const query = "ai_image_credits?select=balance&user_id=eq." + encodeURIComponent(auth.user.id);
    const response = await fetch(url + "/rest/v1/" + query, {
      headers: {
        apikey: anon,
        Authorization: "Bearer " + auth.token,
        "Content-Type": "application/json"
      },
      cache: "no-store"
    });
    const rows = await response.json().catch(() => []);
    if (!response.ok) return json(res, 502, { error: "Could not load image credits." });
    return json(res, 200, { balance: Array.isArray(rows) && rows[0] ? rows[0].balance : 0 });
  } catch (e) {
    return json(res, 500, { error: e.message || "Could not load credits." });
  }
};
