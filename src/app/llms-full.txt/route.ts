import { llmsFull } from "@/site/lib/llms";

export const dynamic = "force-static";

/** The site as plain Markdown, for language models and the tools built on them (llmstxt.org). */
export function GET() {
  return new Response(llmsFull(), { headers: { "content-type": "text/markdown; charset=utf-8", "x-robots-tag": "noindex" } });
}
