import type { Qa } from "./seo";

/*
  The questions people ask before they write, answered once. Each list is printed on a page (components/Faq.tsx)
  and handed to search and answer engines as the same words. Keep every answer true to what the site says elsewhere:
  the two fixed prices are in lib/site.ts, the facts about Hitarth are on the About page.
*/
export const PRICING_QA: Qa[] = [
  {
    q: "How much does a website by Hitarth Desai cost?",
    a: "A one-page landing page is a fixed $750, designed and built from scratch. Anything larger (a company site, an online store, a booking platform, software, a SaaS product or an AI system) is scoped first and quoted, and you get a written scope and a fixed price before any work starts.",
  },
  {
    q: "What is included in the $750 landing page?",
    a: "One page, designed and built around what you sell. The design is custom with no templates, the page is built, launched and handed over, and it stays fully customisable afterwards.",
  },
  {
    q: "What is the care plan?",
    a: "The care plan is $299 a month. It covers maintenance and upkeep of the site, capturing and following up the leads it brings in, and a custom admin panel shaped around how you work.",
  },
  {
    q: "Are the numbers in the quote builder final?",
    a: "No. The landing page and the care plan are the only fixed prices. Every other number in the builder is an indicative starting point, and becomes a fixed price only once you have a written scope. Taxes are not included.",
  },
  {
    q: "Does Hitarth work with clients outside India?",
    a: "Yes. He is based in Surat, India, and works remotely with teams anywhere, on a scoped project or a few days a week. The fixed prices are in US dollars, and the builder can also show rupees.",
  },
  {
    q: "How does a project start?",
    a: "You send a brief through the form on the Contact page; a few lines is enough. Hitarth replies by email with questions or with a scope, and you get a price before any work starts.",
  },
  {
    q: "Who does the work?",
    a: "The person you brief. Every project is designed and built from scratch by Hitarth Desai, with no templates and no hand-offs.",
  },
  {
    q: "What has he built for clients?",
    a: "A venue booking platform for SHOTT, online stores for Fossae and BareNature, company sites for Shah Business Ventures and Reaxon Innovations, the SeerFlow cash-flow product for Tetheric Systems, and one-page sites for Grassroot and Arytrains. Each has its own page under Work.",
  },
];

export const ABOUT_QA: Qa[] = [
  {
    q: "Who is Hitarth Desai?",
    a: "Hitarth Desai is an AI systems engineer based in Surat, Gujarat, India. He builds document-processing infrastructure at InfraDock AI and takes on client work: websites, software, SaaS products and AI systems, each built from scratch.",
  },
  {
    q: "What does Hitarth Desai build?",
    a: "Two things. For clients: websites, online stores, booking platforms, company sites and SaaS products. Underneath them: the AI layer, meaning PDF ingestion, structured extraction from language models, confidence scoring, evaluation and review workflows.",
  },
  {
    q: "What is his background?",
    a: "He studied for a B.E. in Computer Engineering at Gujarat Technological University (class of 2026) and served two terms as AI/ML lead at GDSC Surat. He now works on document-processing infrastructure at InfraDock AI alongside client builds.",
  },
  {
    q: "Where can I find his work online?",
    a: "Client builds are under Work on this site, and his writing is under Notes. His code is on GitHub as hitarthbuilds, he posts on X as @hitarthbuilds, and his open-source Python library confident-extract is on PyPI.",
  },
  {
    q: "How do I hire Hitarth Desai?",
    a: "Use the form on the Contact page or message him on LinkedIn. He works remotely with teams anywhere and replies by email.",
  },
  {
    q: "What does he do outside engineering?",
    a: "He is a powerlifter who has won gold internationally, and a guitarist who plays metal and hard rock in drop A.",
  },
];

export const SYSTEMS_QA: Qa[] = [
  {
    q: "What does Hitarth Desai do at InfraDock AI?",
    a: "He builds document-processing infrastructure: PDF ingestion, adapters, confidence scoring and review workflows. The goal is to make an extraction reliable enough for the system that consumes it.",
  },
  {
    q: "What open-source AI tools has he published?",
    a: "confident-extract, a Python library that turns model responses into schema-validated records using msgspec; promptcrucible, a multi-agent workbench for comparing prompt variants against evaluation harnesses; AnswerRank AI, which scores how discoverable a page is to AI answer engines; and AutoDataset Lab, for profiling and cleaning machine-learning datasets.",
  },
  {
    q: "What does he use to build production AI systems?",
    a: "Python, SQL and PostgreSQL for data services; FastAPI, Docker and async workers for production pipelines; and structured outputs, evaluation harnesses and observability to keep failures visible.",
  },
  {
    q: "Can I hire him to build an AI system or add an AI feature?",
    a: "Yes. AI systems and AI features inside a product are scoped first and quoted. Send a brief from the Contact page and you get a written scope and a fixed price before any work starts.",
  },
];
