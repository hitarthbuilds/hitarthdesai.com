/**
 * Field notes featured on the homepage and at the top of /blog, in order. Dates, reading times and
 * covers come from the posts themselves; the label is a shorter title for the card.
 */
export const FEATURED_NOTES = [
  { slug: "dead-letter-queues-llm-extraction-pipelines", label: "Dead-letter queues for LLM extraction failures" },
  { slug: "constrained-decoding-vs-post-hoc-validation-llm-extraction", label: "Constrained decoding vs post-hoc validation" },
  { slug: "ai-explains-backend-computes-seerflow", label: "AI explains, backend computes" },
] as const;

/**
 * Topics the notes can be filtered by on /blog. A note belongs to a topic when it carries any of
 * the topic's tags (compared without case). A topic no note belongs to is not shown.
 */
export const NOTE_TOPICS = [
  { key: "seerflow", label: "SeerFlow", tags: ["SeerFlow"] },
  { key: "llm", label: "LLM pipelines", tags: ["LLM pipelines", "structured outputs", "schema validation", "document processing", "confident-extract", "production AI"] },
  { key: "money", label: "Payments and cash", tags: ["fintech", "payments", "payment reconciliation", "settlements", "cash on delivery", "forecasting", "unit economics", "returns"] },
  { key: "data", label: "Data correctness", tags: ["data modelling", "data correctness", "data quality", "data engineering", "PostgreSQL", "database migrations"] },
  { key: "reliability", label: "Reliability", tags: ["reliability", "error handling", "observability", "background jobs", "testing", "performance", "latency", "MLOps"] },
] as const;

/** The keys of the topics a note with these tags belongs to. */
export function topicsOf(tags: string[]): string[] {
  const have = new Set(tags.map((t) => t.toLowerCase()));
  return NOTE_TOPICS.filter((t) => t.tags.some((tag) => have.has(tag.toLowerCase()))).map((t) => t.key);
}
