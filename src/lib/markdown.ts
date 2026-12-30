// Server-only: renders a post's Markdown to HTML at build time, with Shiki-highlighted code
// and stable heading ids for the contents list.
import { Marked, type Tokens } from "marked";
import { createHighlighter, type Highlighter } from "shiki";
import { slugify } from "./slug";

export type Heading = { id: string; text: string; depth: 2 | 3 };

const THEME = "min-dark";
const LANGS = ["python", "typescript", "javascript", "json", "bash", "yaml", "sql", "toml"];
let hl: Promise<Highlighter> | null = null;
const highlighter = () => (hl ??= createHighlighter({ themes: [THEME], langs: LANGS }));

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// marked escapes heading text; React escapes the contents list again, so give it plain characters.
const unescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

export async function renderMarkdown(src: string): Promise<{ html: string; headings: Heading[] }> {
  const h = await highlighter();
  const headings: Heading[] = [];
  const seen = new Map<string, number>();
  const marked = new Marked({
    async: true,
    gfm: true,
    walkTokens: (token) => {
      if (token.type !== "code") return;
      const t = token as Tokens.Code;
      const lang = LANGS.includes(t.lang ?? "") ? t.lang! : "text";
      const code = lang === "text" ? `<pre class="shiki"><code>${escape(t.text)}</code></pre>` : h.codeToHtml(t.text, { lang, theme: THEME });
      Object.assign(token, { type: "html", block: true, pre: false, text: `<div class="code-block" data-lang="${lang}">${code}</div>` });
    },
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        let id = slugify(inner);
        const n = seen.get(id) ?? 0;
        seen.set(id, n + 1);
        if (n) id = `${id}-${n}`;
        if (depth === 2 || depth === 3) headings.push({ id, text: unescape(inner.replace(/<[^>]+>/g, "")), depth });
        return `<h${depth} id="${id}">${inner}</h${depth}>`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const external = /^https?:\/\//.test(href) && !href.startsWith("https://hitarthdesai.com");
        const local = href.replace(/^https:\/\/hitarthdesai\.com/, "").replace(/\/$/, "") || "/";
        const t = title ? ` title="${title}"` : "";
        return external ? `<a href="${href}"${t} target="_blank" rel="noopener noreferrer">${text}</a>` : `<a href="${local}"${t}>${text}</a>`;
      },
    },
  });
  // The page renders the title itself, so drop the post's own leading H1.
  const body = src.replace(/^\s*#\s+[^\n]+\n/, "");
  const html = await marked.parse(body);
  return { html, headings };
}
