const { json, userFromRequest, db } = require("./_lib/ai-image");
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  try {
    const auth = await userFromRequest(req);
    if (!auth) return json(res, 401, { error: "Please sign in." });
    const rows = await db("ai_image_credits?select=balance&user_id=eq." + encodeURIComponent(auth.user.id));
    return json(res, 200, { balance: rows && rows[0] ? rows[0].balance : 0 });
  } catch (e) { return json(res, 500, { error: e.message || "Could not load credits." }); }
};