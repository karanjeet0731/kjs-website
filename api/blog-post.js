// Server-renders a blog article at /blog/<slug> so search engines and link
// previews get the full title, description and article text in the HTML.
// The page uses the normal journal template (blog/index.html); its script
// picks up window.__POST__ and renders the interactive view without refetching.
const fs = require("fs");
const path = require("path");

const SUPABASE_URL = "https://psxyqzgezjfzuawdyzmp.supabase.co";
// Public (publishable) key, the same one the journal page already uses in the browser.
const SUPABASE_KEY = "sb_publishable_Iw7QyPNmZkVPpELo_LMDmA_lcFbUq3s";
const SITE = "https://kjscreative.in";

let template = null;
let notFound = null;
function read(file) {
  return fs.readFileSync(path.join(process.cwd(), file), "utf8");
}

const esc = (s) =>
  String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// JSON that is safe to place inside <script>
const safeJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

function send404(res) {
  try { notFound = notFound || read("404.html"); } catch (e) { notFound = "<h1>Page not found</h1>"; }
  res.statusCode = 404;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=60");
  res.end(notFound);
}

module.exports = async function handler(req, res) {
  const slug = String((req.query && req.query.slug) || "").toLowerCase();
  if (!/^[a-z0-9-]{1,160}$/.test(slug)) return send404(res);

  let post;
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/blog_posts?select=*&slug=eq.${encodeURIComponent(slug)}&status=eq.published&limit=1`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    if (!r.ok) throw new Error(`Supabase ${r.status}`);
    const rows = await r.json();
    post = rows && rows[0];
  } catch (e) {
    // Data source down: fall back to the client-rendered page rather than a hard error.
    try {
      template = template || read("blog/index.html");
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      return res.end(template);
    } catch (e2) {
      res.statusCode = 503;
      return res.end("Temporarily unavailable");
    }
  }
  if (!post) return send404(res);

  template = template || read("blog/index.html");

  const url = `${SITE}/blog/${slug}`;
  const canonical = post.canonical_url && /^https?:\/\//.test(post.canonical_url) ? post.canonical_url : url;
  const title = `${post.seo_title || post.title} — KJS Creative`;
  const desc = post.meta_description || post.excerpt || "Creative insights from KJS Creative.";
  const image = post.featured_image_url || `${SITE}/og-image.jpg`;
  const published = post.published_at || post.created_at;
  const modified = post.updated_at || published;

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: post.title,
        description: desc,
        image: [image],
        datePublished: published,
        dateModified: modified,
        author: { "@type": "Organization", name: post.author_name || "KJS Creative", url: `${SITE}/` },
        publisher: { "@type": "Organization", name: "KJS Creative", logo: { "@type": "ImageObject", url: `${SITE}/icon-512.png` } },
        mainEntityOfPage: canonical,
        articleSection: post.category || undefined,
        keywords: Array.isArray(post.tags) && post.tags.length ? post.tags.join(", ") : undefined,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Journal", item: `${SITE}/blog` },
          { "@type": "ListItem", position: 3, name: post.title, item: canonical },
        ],
      },
    ],
  };

  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:site_name" content="KJS Creative">`,
    `<meta property="og:title" content="${esc(post.seo_title || post.title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(canonical)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    published ? `<meta property="article:published_time" content="${esc(published)}">` : "",
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(post.seo_title || post.title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(image)}">`,
    `<script type="application/ld+json">${safeJson(schema)}</script>`,
    `<script>window.__POST__=${safeJson(post)};</script>`,
  ].join("\n");

  // Article text in the raw HTML; the page script replaces it with the full interactive view.
  const body =
    `<main id="articleView" class="article-wrap"><article class="article"><div class="article-main">` +
    `<header class="article-top"><div class="article-kicker">${esc(post.category || "KJS Creative Journal")}</div>` +
    `<h1>${esc(post.title)}</h1><p class="article-deck">${esc(post.excerpt || "")}</p></header>` +
    (post.featured_image_url ? `<img class="cover" src="${esc(post.featured_image_url)}" alt="${esc(post.title)}">` : "") +
    `<div class="article-body">${post.content_html || ""}</div></div></article></main>`;

  let html = template
    // drop the template's generic title/description/share type; ours go in their place
    .replace(/<title>[\s\S]*?<\/title>/, "")
    .replace(/<meta name="description"[^>]*>/, "")
    .replace(/<meta property="og:type"[^>]*>/, "")
    .replace(/<meta name="twitter:card"[^>]*>/, "")
    .replace(/<meta property="og:image"[^>]*>/, "")
    // the template's client-side canonical tag is not needed here
    .replace(/<script>\(function\(\)\{var p=new URLSearchParams\(location\.search\)\.get\('post'\);[\s\S]*?<\/script>/, "")
    .replace("</head>", `${head}\n</head>`)
    .replace(/<h1>(Ideas that[\s\S]*?)<\/h1>/, "<p>$1</p>")
    .replace('<main id="list">', '<main id="list" class="hide">')
    .replace('<main id="articleView" class="article-wrap hide"></main>', body);

  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
  res.end(html);
};
