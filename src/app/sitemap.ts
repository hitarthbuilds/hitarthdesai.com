import type { MetadataRoute } from "next";
import { getPosts } from "@/lib/posts";
import { cases } from "@/site/lib/cases";
import { COST_UPDATED, costs } from "@/site/lib/cost";
import { hires } from "@/site/lib/hire";
import { abs } from "@/site/lib/seo";

/* Every public page. The notes carry their own dates; the rest take the date of the newest note, which is when the site was last built with new writing. */
export default function sitemap(): MetadataRoute.Sitemap {
  const posts = getPosts();
  const fresh = posts[0]?.date;
  return [
    { url: abs("/"), lastModified: fresh, changeFrequency: "weekly", priority: 1 },
    { url: abs("/work"), lastModified: fresh, changeFrequency: "monthly", priority: 0.9 },
    { url: abs("/pricing"), changeFrequency: "monthly", priority: 0.9 },
    { url: abs("/contact"), changeFrequency: "yearly", priority: 0.8 },
    { url: abs("/systems"), changeFrequency: "monthly", priority: 0.8 },
    { url: abs("/about"), changeFrequency: "yearly", priority: 0.8 },
    { url: abs("/blog"), lastModified: fresh, changeFrequency: "daily", priority: 0.8 },
    { url: abs("/hire"), changeFrequency: "monthly", priority: 0.9 },
    ...hires.map((h) => ({ url: abs(`/hire/${h.slug}`), changeFrequency: "monthly" as const, priority: 0.9 })),
    ...costs.map((c) => ({ url: abs(`/cost/${c.slug}`), lastModified: COST_UPDATED, changeFrequency: "monthly" as const, priority: 0.8 })),
    ...cases.map((c) => ({ url: abs(c.href), changeFrequency: "monthly" as const, priority: 0.8, images: [abs(c.cover)] })),
    ...posts.map((p) => ({ url: abs(`/blog/${p.slug}`), lastModified: p.date, changeFrequency: "yearly" as const, priority: 0.7 })),
  ];
}
