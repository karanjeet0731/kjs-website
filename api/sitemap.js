// /sitemap.xml — static pages plus every published blog post, so new
// articles are listed automatically.
const SUPABASE_URL = "https://psxyqzgezjfzuawdyzmp.supabase.co";
const SUPABASE_KEY = "sb_publishable_Iw7QyPNmZkVPpELo_LMDmA_lcFbUq3s";
const SITE = "https://kjscreative.in";

const PAGES = [
  ["/", "weekly", "1.0"],
  ["/ai-creative-services/", "monthly", "0.9"],
  ["/get-started/", "monthly", "0.8"],
  ["/blog", "weekly", "0.7"],
  ["/tools/", "monthly", "0.7"],
  ["/tools/qr-code-generator.html", "monthly", "0.6"],
  ["/tools/image-compressor.html", "monthly", "0.6"],
  ["/tools/bg-remover.html", "monthly", "0.6"],
  ["/tools/background-remover.html", "monthly", "0.5"],
  ["/tools/file-converter.html", "monthly", "0.6"],
  ["/tools/color-contrast-checker.html", "monthly", "0.6"],
  ["/tools/ai-color-palettes.html", "monthly", "0.6"],
  ["/tools/font-text-pairs.html", "monthly", "0.5"],
  ["/tools/utm-builder.html", "monthly", "0.6"],
  ["/tools/caption-hashtag.html", "monthly", "0.6"],
  ["/tools/ai-image-generator.html", "monthly", "0.6"],
  ["/tools/ai-text-generator.html", "monthly", "0.5"],
  ["/tools/ai-video-prompt-generator.html", "monthly", "0.5"],
  ["/tools/brand-score-ai.html", "monthly", "0.5"],
];

const xmlEsc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);

module.exports = async function handler(req, res) {
  let posts = [];
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/blog_posts?select=slug,updated_at,published_at&status=eq.published&order=published_at.desc.nullslast`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    if (r.ok) posts = await r.json();
  } catch (e) { /* still return the static pages */ }

  const urls = PAGES.map(([p, f, pr]) => `  <url><loc>${SITE}${p}</loc><changefreq>${f}</changefreq><priority>${pr}</priority></url>`);
  for (const p of Array.isArray(posts) ? posts : []) {
    if (!p.slug || !/^[a-z0-9-]+$/.test(p.slug)) continue;
    const d = (p.updated_at || p.published_at || "").slice(0, 10);
    urls.push(`  <url><loc>${SITE}/blog/${xmlEsc(p.slug)}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}<priority>0.6</priority></url>`);
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
};
