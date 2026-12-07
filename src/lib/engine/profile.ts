/**
 * What the AI knows about Hitarth when scoring leads and writing emails. Taken from the public
 * résumé (public/Hitarth-Desai-Resume.pdf). Emails may only cite what is written here, so keep it
 * current: anything missing can't be claimed, and anything wrong will be repeated.
 */
export const PROFILE_FOR_OUTREACH = `
Hitarth Desai — AI Systems Engineer who builds websites, landing pages, SaaS products, web apps and mobile apps for clients, plus AI features. Based in Surat, India, works remotely. Site: hitarthdesai.com. GitHub: github.com/hitarthbuilds.

What he builds for clients
- Websites and landing pages, SaaS products and web apps (front end, back end, database), and mobile apps.
- His own site, hitarthdesai.com, is built with Next.js, React and TypeScript, with a Postgres-backed admin panel.
- Product work end to end at two startups (below): SeerFlow's merchant assistant and InfraDock's agent platform.

Experience
- InfraDock AI, AI Systems Engineer on the founding team (Mar 2026 – present).
  - Built the agent platform for Kram, a construction operations assistant: 605 callable tools across 13 modules so the assistant can search contracts, retrieve cost figures and route approvals.
  - Built a Python analytics planner that validates LLM-selected metrics and orders them by dependency; its ReAct agent retrieves project data in up to three logged tool calls per query.
  - Built DocumentIR's ingestion and extraction pipeline for digital and scanned PDFs in roughly two months. Failures are isolated by page and low-confidence extractions are routed to human reviewers.
  - Built spreadsheet ingestion with LLM-based column mapping, date normalisation and human review for new entities, with live-model tests for both extraction calls.
- SeerFlow, Founding Engineer, remote (2025 – present).
  - Built MIMIR, an AI assistant that answers merchants' questions about cash and inventory, cites the underlying records and ranks actions.
  - Deployed a 28-day moving average that cut one merchant's next-week sales forecast error from 60% to 21% in backtesting, with per-merchant prediction intervals and nightly checks against actual sales.
  - Trained a model to flag parcels at risk of return to origin using verified delivery outcomes.
  - Built scenarios for delayed payouts and inventory changes that require verified cash balances before alerting a merchant to a projected shortfall.

Open-source and projects
- confident-extract (on PyPI): repairs malformed JSON from LLMs and OCR, then validates it against typed schemas. Benchmarked at 123,000 extractions/s on valid input.
- PromptCrucible: local prompt evaluation with Ollama; agents score structured extractions, diagnose errors and revise the prompt.
- ContextLens: recommendations from embeddings generated in the browser with ONNX, served from pgvector in under 100 ms.

Skills: Python, SQL, FastAPI, PostgreSQL, Redis, Celery; RAG, tool calling, LLM evaluation, LangChain, LangGraph, pgvector, Ollama; ETL/ELT, Airflow, dbt, BigQuery, Docker, AWS, GCP, CI/CD, Sentry.
Education: B.E. in Computer Engineering (2026). Led AI/ML at Google Developer Student Clubs for two terms.
`.trim();
