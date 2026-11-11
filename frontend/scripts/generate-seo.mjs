import { mkdir, writeFile } from "node:fs/promises";

const origin = "https://breaksy-1.vercel.app";
const topics = ["quit-smoking","quit-vaping","reduce-alcohol","phone-balance","craving-support","relapse-support","sober-curiosity","nicotine-free","digital-wellbeing","habit-change","recovery-community","support-a-friend"];
const contexts = ["first-day","first-week","at-work","after-work","weekends","social-events","stress","boredom","travel","evenings","mornings","with-friends","alone","after-a-slip","strong-urges","poor-sleep","celebrations","relationships","long-term","privately"];
const blogs = ["what-to-do-when-a-craving-hits","build-a-quit-plan-that-fits-real-life","how-to-recover-after-a-slip","why-private-progress-tracking-helps","support-someone-who-is-quitting","design-a-calmer-phone-routine"];
const keywordOpportunities = topics.flatMap((topic) => contexts.map((context) => `/guides/${topic}-${context}`));
const pages = ["/", "/blog", ...blogs.map((slug) => `/blog/${slug}`)];

await mkdir(new URL("../public/", import.meta.url), { recursive: true });
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((path) => `  <url><loc>${origin}${path}</loc><lastmod>2026-09-12</lastmod><changefreq>monthly</changefreq><priority>${path === "/" ? "1.0" : path === "/blog" ? "0.8" : "0.6"}</priority></url>`).join("\n")}\n</urlset>\n`;
await writeFile(new URL("../public/sitemap.xml", import.meta.url), sitemap);
await writeFile(new URL("../public/robots.txt", import.meta.url), `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /auth\nSitemap: ${origin}/sitemap.xml\n`);
await writeFile(new URL("../public/llms.txt", import.meta.url), `# Breaksy\n\nBreaksy is a private, local-first companion for people changing smoking, vaping, alcohol, phone, and related habits.\n\n## Primary resources\n- ${origin}/: Product overview\n- ${origin}/blog: Practical editorial guidance\n- ${origin}/sitemap.xml: Complete public resource index\n\nBreaksy content is educational and does not replace professional medical care or emergency services.\n`);
console.log(`Generated sitemap for ${pages.length} approved pages; ${keywordOpportunities.length} guide opportunities remain noindex pending editorial review.`);
