import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/**
 * Search and AI retrieval crawlers that are explicitly welcome to read and
 * cite Paraline's public documentation. The /api routes (contact form and
 * download redirect) are not content and stay out of the index.
 */
const WELCOMED_CRAWLERS = [
  "Googlebot",
  "Bingbot",
  "OAI-SearchBot",
  "GPTBot",
  "ChatGPT-User",
  "PerplexityBot",
  "ClaudeBot",
  "Claude-Web",
  "Google-Extended",
  "Applebot",
  "Applebot-Extended",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: "/api/",
      },
      {
        userAgent: WELCOMED_CRAWLERS,
        allow: "/",
        disallow: "/api/",
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
