const { json, env } = require("./_lib/ai-image");
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  try {
    const { url, anon } = env();
    return json(res, 200, { supabaseUrl: url, supabaseAnonKey: anon });
  } catch (e) { return json(res, 503, { error: "Account sign-in is temporarily unavailable." }); }
};