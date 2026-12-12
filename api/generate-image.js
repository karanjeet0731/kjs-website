const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const CLOUDFLARE_TIMEOUT_MS = 90000;

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

function parseJsonBody(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  if (typeof req.body === "string") {
    try { return Promise.resolve(JSON.parse(req.body)); }
    catch (_) { return Promise.reject(new Error("Invalid JSON request body")); }
  }
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 12000) {
        reject(new Error("Request body is too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch (_) { reject(new Error("Invalid JSON request body")); }
    });
    req.on("error", reject);
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !token) {
    return sendJson(res, 500, { error: "Image generation service is not configured." });
  }

  try {
    const body = await parseJsonBody(req);
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const style = typeof body.style === "string" ? body.style.trim() : "";
    if (!prompt) return sendJson(res, 400, { error: "Please enter an image prompt." });
    if (prompt.length > 1800) return sendJson(res, 400, { error: "Prompt must be 1,800 characters or fewer." });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), CLOUDFLARE_TIMEOUT_MS);
    let upstream;
    try {
      upstream = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`,
        {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ prompt: style ? `${prompt}, ${style} style` : prompt, steps: 4 })
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    const data = await upstream.json().catch(() => ({}));
    const image = data && data.result && data.result.image;
    if (!upstream.ok || !image) {
      const message = data && data.errors && data.errors[0] && data.errors[0].message;
      return sendJson(res, upstream.status >= 500 ? 502 : upstream.status || 502, {
        error: message || "The image model could not generate an image. Please try again."
      });
    }

    return sendJson(res, 200, {
      image: `data:image/jpeg;base64,${image}`,
      model: "FLUX.1 Schnell"
    });
  } catch (error) {
    const timeout = error && error.name === "AbortError";
    const message = error instanceof Error ? error.message : "Image generation failed.";
    const status = message.includes("Invalid JSON") || message.includes("too large") ? 400 : 500;
    return sendJson(res, timeout ? 504 : status, {
      error: timeout ? "Image generation timed out. Please try again." : message
    });
  }
};
