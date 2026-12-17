const { json } = require("./_lib/ai-image");

// Image generation now runs on the user's own ComfyUI installation.
// This endpoint is intentionally retired so no hosted image provider is called.
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  return json(res, 410, {
    error: "Hosted image generation has been retired. Start KJS Local AI Bridge on your Mac and use the local ComfyUI engine.",
    code: "LOCAL_COMFYUI_REQUIRED"
  });
};
