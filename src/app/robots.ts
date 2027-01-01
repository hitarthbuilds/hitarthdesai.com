import type { MetadataRoute } from "next";
import { PROFILE } from "@/content/profile";
import { IS_CANONICAL_HOST } from "@/lib/site";

const PRIVATE = ["/admin", "/unsubscribe", "/api/"];

/*
  The crawlers behind AI search and assistants, named so that the choice is written down: they may read every
  public page, the same as a search engine. A crawler with its own group ignores the "*" group, so the private
  paths are repeated for each. To keep one of them out, move its name to a group with `disallow: "/"`.
*/
const AI = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "Amazonbot",
  "Meta-ExternalAgent",
  "MistralAI-User",
  "DuckAssistBot",
  "CCBot",
];

export default function robots(): MetadataRoute.Robots {
  // Previews and *.vercel.app builds stay out of search.
  if (!IS_CANONICAL_HOST) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: AI, allow: "/", disallow: PRIVATE },
    ],
    sitemap: `${PROFILE.url}/sitemap.xml`,
    host: PROFILE.url,
  };
}
