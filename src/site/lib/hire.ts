import { money, lakh } from "./pricing";
import type { Qa } from "./seo";
import { pricing, type Preset } from "./site";

/*
  The hire pages: one sheet per role a buyer searches for ("hire an AI engineer", "hire a Next.js developer").
  Each says what can be hired, what has been built, what it costs and how it starts.

  Rules for this file:
  - Every fact is one the rest of the site already states (lib/site.ts, the About and Systems pages, the field notes).
  - Every price is read from `pricing` in lib/site.ts, so a change there changes it here. Only the landing page and
    the care plan are fixed; everything else is an indicative starting point and is always called one.
  - No client results, response times, availability or team size are claimed.
*/

const base = (id: string) => pricing.bases.find((b) => b.id === id)!;
const addon = (id: string) => pricing.addons.find((a) => a.id === id)!;
const $ = (usd: number) => money(usd);
const rs = (usd: number) => money(usd, "inr");
const wk = (n: number) => `about ${n} week${n === 1 ? "" : "s"}`;

const LANDING = base("landing");
const SITE = base("site");
const STORE = base("store");
const PLATFORM = base("platform");
const SOFTWARE = base("software");
const SAAS = base("saas");
const AI = base("ai");
const CONSULT = base("consult");
const AIFEATURE = addon("aifeature");
const OPS = addon("ops");
const CMS = addon("cms");
const CARE = pricing.care.perMonth;

export type Scope = { name: string; text: string };
export type PriceRow = { what: string; price: string; time: string; fixed?: boolean };
export type Hire = {
  slug: string;
  /* The role as a buyer would type it, and a shorter label for lists. */
  role: string;
  label: string;
  /* Which box the enquiry form ticks for someone arriving from this page (components/EnquiryForm.tsx). */
  want: string;
  title: string;
  desc: string;
  /* The headline: a drawn line and a filled line. */
  h1: { thin: string; solid: string };
  /* What the dimension line under the headline measures. */
  span: string;
  lede: string[];
  facts: [string, string][];
  scopes: Scope[];
  /* Client builds shown as evidence, by id (lib/cases.ts), and what to say about them. */
  proof: { ids: string[]; title: string; text: string; tools?: boolean };
  prices: PriceRow[];
  preset: Preset;
  /* The cost guide that goes with this role (lib/cost.ts). */
  guide: string;
  fit: string[];
  unfit: string[];
  /* Field notes worth reading next, by slug. A slug that no longer exists is skipped. */
  notes: string[];
  qa: Qa[];
  /* What the structured data says is being offered, and from what price. */
  service: { type: string; from: number };
  /* Set on the one page that is about a place. */
  local?: boolean;
};

/* The same four steps on every sheet. They are the ones the Pricing and Contact pages describe. */
export const STEPS: { name: string; text: string }[] = [
  { name: "Brief", text: "You send a few lines through the form: what you need, and by when if there is a date." },
  { name: "Scope and price", text: "I reply by email with questions or with a written scope. You get a fixed price before any work starts." },
  { name: "Build", text: "I design it and build it myself, from scratch. No templates, and nobody it gets handed to." },
  { name: "Launch and handover", text: "It goes live and it is yours. It stays fully customisable, and the care plan is there if you want it looked after." },
];

const INDICATIVE = "Indicative starting point";

export const hires: Hire[] = [
  {
    slug: "ai-engineer",
    role: "AI engineer",
    label: "AI engineer",
    want: "ai-systems",
    title: "Hire an AI engineer: production LLM systems",
    desc: `Hire Hitarth Desai, an AI systems engineer, for LLM extraction, evaluation and AI features. AI systems from about ${$(AI.price)}, with a fixed price before work starts.`,
    h1: { thin: "Hire an", solid: "AI engineer." },
    span: "the part that has to be right",
    lede: [
      `I am Hitarth Desai, an AI systems engineer in Surat, India, working with teams anywhere. I build the layer that makes a language model safe to depend on: extraction that returns valid records, scores that say when to doubt them, and tests that catch a regression before your customers do.`,
      `An AI system is quoted from about ${$(AI.price)}. One AI feature inside a product you already run, from about ${$(AIFEATURE.price)}. Both are indicative: you get a written scope and a fixed price before any work starts.`,
    ],
    facts: [
      ["Role", "AI systems engineer"],
      ["Day job", "Document-processing infrastructure at InfraDock AI"],
      ["Works with", "Teams anywhere, remotely"],
      ["Engagement", "A scoped project, or a few days a week"],
      ["Starts at", `${$(AIFEATURE.price)} for a feature, ${$(AI.price)} for a system (indicative)`],
      ["Built with", "Python · FastAPI · PostgreSQL · Docker · async workers"],
    ],
    scopes: [
      {
        name: "Document extraction pipelines",
        text: "PDFs and scans in, schema-valid records out. Ingestion, model calls, validation, a confidence score on every extraction, and a review queue for the ones that should not be trusted yet.",
      },
      {
        name: "An AI feature inside your product",
        text: "The model explains and your backend computes. In SeerFlow the figures come from backend services, and a numeric guardrail rejects any amount that does not appear in the underlying data.",
      },
      {
        name: "Structured outputs you can build on",
        text: "Schemas, constrained decoding and validation after the fact, used together, so the code downstream receives a typed record or a clear failure. confident-extract does this in the open.",
      },
      {
        name: "Evaluation harnesses",
        text: "A test set built from your real cases, and a harness that scores every prompt or model change against it. “It seems better” becomes a number you can compare.",
      },
      {
        name: "Hardening a pipeline that already runs",
        text: "Backpressure, retry budgets, dead-letter queues and schema-drift checks, for a system that works in the demo and fails in ways nobody sees.",
      },
      {
        name: "A second opinion",
        text: `A week of consultancy, from about ${$(CONSULT.price)}. I read the system and its failures, and write down what to fix first and why.`,
      },
    ],
    proof: {
      ids: ["seerflow"],
      title: "It is what I do all week.",
      text: "My day job is document-processing infrastructure at InfraDock AI: PDF ingestion, adapters, confidence scoring and review workflows. The client build below uses the same rule, and the four tools are open source, so you can read the code before you write to me.",
      tools: true,
    },
    prices: [
      { what: "A week of consultancy", price: $(CONSULT.price), time: wk(CONSULT.weeks) },
      { what: "One AI feature inside an existing product", price: $(AIFEATURE.price), time: `adds ${wk(AIFEATURE.weeks)}` },
      { what: "A first AI system", price: $(AI.price), time: wk(AI.weeks) },
      { what: "A SaaS product with an AI feature in it", price: $(SAAS.price + AIFEATURE.price), time: wk(SAAS.weeks + AIFEATURE.weeks) },
    ],
    preset: { base: "ai", addons: [] },
    guide: "ai-agent",
    fit: [
      "You have a model that demos well and a workflow that cannot afford its mistakes.",
      "You want one engineer to own the pipeline end to end, from ingestion to the review screen.",
      "You want a written scope and a fixed price before anything is built.",
    ],
    unfit: [
      "You need a research team to train a model from scratch.",
      "You want a chat window wrapped around an API with no tests behind it.",
      "You need ten engineers at once. I work alone.",
    ],
    notes: [
      "beyond-prompt-engineering-ai-systems-layer",
      "confidence-scores-llm-extraction",
      "constrained-decoding-vs-post-hoc-validation-llm-extraction",
      "dead-letter-queues-llm-extraction-pipelines",
      "synthetic-data-eval-sets-llm",
      "backpressure-retry-budgets-llm-services",
    ],
    qa: [
      {
        q: "How much does it cost to hire an AI engineer?",
        a: `Hitarth Desai quotes a first AI system from about ${$(AI.price)} and one AI feature inside an existing product from about ${$(AIFEATURE.price)}. A week of consultancy starts at about ${$(CONSULT.price)}. These are indicative starting points: each project is scoped first, and you get a fixed price in writing before work starts.`,
      },
      {
        q: "What kind of AI work does Hitarth Desai take on?",
        a: "Document extraction pipelines, AI features inside products, structured outputs, evaluation harnesses, and hardening pipelines that already run. His day job is document-processing infrastructure at InfraDock AI.",
      },
      {
        q: "Does he build AI agents?",
        a: "He builds AI systems, and an agent is one shape such a system can take: a language model in a loop with tools. What decides whether an agent can be trusted is the layer underneath it, which is validated outputs, an evaluation set and limits on what it may do. That layer is his specialism.",
      },
      {
        q: "What does he build AI systems with?",
        a: "Python, SQL and PostgreSQL for data services; FastAPI, Docker and async workers for production pipelines; and structured outputs, evaluation harnesses and observability to keep failures visible.",
      },
      {
        q: "Can he work with a team outside India?",
        a: "Yes. He is based in Surat, India, which is on Indian Standard Time (UTC+5:30), and works remotely with teams anywhere, on a scoped project or a few days a week. Prices are in US dollars.",
      },
      {
        q: "How do I start?",
        a: "Send a few lines through the form on the Contact page. He replies by email with questions or with a scope, and you get a price before any work starts.",
      },
    ],
    service: { type: "AI systems engineering", from: AIFEATURE.price },
  },
  {
    slug: "nextjs-developer",
    role: "Next.js developer",
    label: "Next.js developer",
    want: "websites",
    title: "Hire a Next.js developer for a custom build",
    desc: `Hire Hitarth Desai to design and build in Next.js and TypeScript. Landing pages are a fixed ${$(LANDING.price)}; company sites and platforms are scoped and quoted.`,
    h1: { thin: "Hire a", solid: "Next.js developer." },
    span: "design, front end and back end: one person",
    lede: [
      `I design and build websites and web apps in Next.js and TypeScript, from the first screen to the database behind it. SHOTT’s booking platform and the Arytrains coaching site are Next.js builds, and so is the site you are reading.`,
      `A one-page landing page is a fixed ${$(LANDING.price)}. A company site is quoted from about ${$(SITE.price)} and a booking platform from about ${$(PLATFORM.price)}. Those two are indicative: the fixed price comes with a written scope.`,
    ],
    facts: [
      ["Role", "Next.js and React developer"],
      ["Also", "Designs what he builds"],
      ["Works with", "Teams anywhere, remotely"],
      ["Engagement", "A scoped project, or a few days a week"],
      ["Starts at", `${$(LANDING.price)} for a landing page (fixed)`],
      ["Built with", "Next.js · React · TypeScript · PostgreSQL · Three.js"],
    ],
    scopes: [
      {
        name: "Landing pages and company sites",
        text: `One page or twenty, designed from scratch around what you sell. One page is a fixed ${$(LANDING.price)}; a company site starts at about ${$(SITE.price)}.`,
      },
      {
        name: "Platforms with a back office",
        text: "Bookings, accounts, roles and reports. SHOTT runs five venues: the server checks the venue, the slot and the quote before a booking exists, and every booking issues a signed QR ticket.",
      },
      {
        name: "Motion that survives a phone",
        text: "Scroll-driven scenes, canvas and Three.js, with a path for reduced motion. On the Shah Business Ventures site the motion adapts to the device it is running on.",
      },
      {
        name: "An admin panel for your content",
        text: `A panel shaped around how you work, so changing words, pictures and prices does not need a developer. It adds about ${$(CMS.price)}, and it is part of the care plan.`,
      },
      {
        name: "Search and speed",
        text: "Metadata, structured data, a sitemap and a share card on every page. On 1 January 2027 this site’s home page scored 99 for performance and 100 for accessibility, best practices and SEO on Google’s PageSpeed test for mobile.",
      },
      {
        name: "A few days a week with your team",
        text: "Not every job is a project. I also work a few days a week with a team that already has a codebase and a roadmap.",
      },
    ],
    proof: {
      ids: ["shott", "arytrains", "shahbv", "reaxon"],
      title: "Four you can open in another tab.",
      text: "SHOTT and Arytrains are built with Next.js and TypeScript. Shah Business Ventures and Reaxon Innovations are React and TypeScript. Each card opens the full case, with the stack it was built on.",
    },
    prices: [
      { what: "Landing page", price: $(LANDING.price), time: wk(LANDING.weeks), fixed: true },
      { what: "Company site", price: $(SITE.price), time: wk(SITE.weeks) },
      { what: "Software for one team", price: $(SOFTWARE.price), time: wk(SOFTWARE.weeks) },
      { what: "Booking platform", price: $(PLATFORM.price), time: wk(PLATFORM.weeks) },
      { what: "Care plan, each month", price: $(CARE), time: "monthly", fixed: true },
    ],
    preset: { base: "site", addons: ["cms"] },
    guide: "website",
    fit: [
      "You want the person who designs it to be the person who builds it.",
      "You care how it moves and how fast it loads.",
      "There is real back-end work behind the pages: bookings, payments, accounts.",
    ],
    unfit: [
      "You want a theme or a template installed. Everything here is built from scratch.",
      "You need a large team at once. I work alone.",
      "You want it started before there is a scope. The scope comes first.",
    ],
    notes: ["signed-edge-relay-seerflow", "one-calculation-many-screens-seerflow", "rollback-safe-migrations-seerflow", "wait-after-the-work-debounce-seerflow"],
    qa: [
      {
        q: "How much does it cost to hire a Next.js developer?",
        a: `With Hitarth Desai, a one-page landing page is a fixed ${$(LANDING.price)}. A company site is quoted from about ${$(SITE.price)}, a booking platform from about ${$(PLATFORM.price)} and a SaaS product from about ${$(SAAS.price)}. The larger figures are indicative starting points; you get a fixed price with a written scope before work starts.`,
      },
      {
        q: "Which sites has he built with Next.js?",
        a: "SHOTT, a booking platform for five venues, and Arytrains, a coaching site with a coach login, are built with Next.js and TypeScript. hitarthdesai.com is a Next.js site too. Shah Business Ventures, BareNature and Reaxon Innovations are React builds.",
      },
      {
        q: "Does he design as well as develop?",
        a: "Yes. Every project is designed and built from scratch by him, with no templates and no hand-offs.",
      },
      {
        q: "Can he join an existing team or codebase?",
        a: "Yes. He works remotely with teams anywhere, on a scoped project or a few days a week.",
      },
      {
        q: "What does he use besides Next.js?",
        a: "React and TypeScript throughout; PostgreSQL, SQLite or Turso for data; Three.js, canvas, GSAP and Framer Motion for motion; and Node.js where a separate back end is the better fit.",
      },
      {
        q: "Who maintains the site after launch?",
        a: `You can: it is handed over and stays fully customisable. Or the care plan, at ${$(CARE)} a month, covers maintenance and upkeep, capturing and following up leads, and a custom admin panel.`,
      },
    ],
    service: { type: "Next.js web development", from: LANDING.price },
  },
  {
    slug: "saas-developer",
    role: "SaaS developer",
    label: "SaaS developer",
    want: "saas",
    title: "Hire a SaaS developer to build your MVP",
    desc: `Hire Hitarth Desai to design and build a SaaS product from schema to screen. MVPs are quoted from about ${$(SAAS.price)}, with a fixed price before work starts.`,
    h1: { thin: "Hire a", solid: "SaaS developer." },
    span: "from the first schema to the first paying customer",
    lede: [
      `I build SaaS products from the first schema to the screen a customer pays for. SeerFlow, a cash-flow product for D2C brands, is the one you can read about in the most detail: I have written up its ingestion, reconciliation and forecasting one field note at a time.`,
      `A SaaS product is quoted from about ${$(SAAS.price)} and ${wk(SAAS.weeks)}. Software for a single team starts lower, at about ${$(SOFTWARE.price)}. Both are indicative until there is a written scope.`,
    ],
    facts: [
      ["Role", "SaaS product engineer"],
      ["Covers", "Design, front end, back end, data"],
      ["Works with", "Founders and teams anywhere, remotely"],
      ["Engagement", "A scoped project, or a few days a week"],
      ["Starts at", `${$(SAAS.price)} for a product, ${$(SOFTWARE.price)} for software (indicative)`],
      ["Built with", "Next.js · TypeScript · Python · FastAPI · PostgreSQL"],
    ],
    scopes: [
      {
        name: "A first version you can charge for",
        text: "The one workflow the product exists for, built end to end, with a desk for your own team behind it. Small enough to ship and right where it matters.",
      },
      {
        name: "One place that does the arithmetic",
        text: "Each figure is computed once, in the backend, and every screen reads it from there. SeerFlow’s pages stopped doing arithmetic for exactly this reason.",
      },
      {
        name: "Integrations that cope with real feeds",
        text: "Gateways, couriers and marketplaces send files and events that disagree with each other. SeerFlow turns them into one set of facts and reconciles payouts against orders.",
      },
      {
        name: "An AI feature that cannot invent numbers",
        text: `The model explains what the backend computed, and a numeric guardrail rejects any amount that is not in the data. It adds about ${$(AIFEATURE.price)}.`,
      },
      {
        name: "Operations you can undo",
        text: "Migrations marked safe to roll back, imports that resume after a worker is killed, and saved reports that stay tied to the version of the formula that made them.",
      },
      {
        name: "Many venues, many roles",
        text: "SHOTT has five venues, each with its own games, deals and hours. Staff check guests in at their own venue, and reports run by date.",
      },
    ],
    proof: {
      ids: ["seerflow", "shott"],
      title: "Two products, both live.",
      text: "SeerFlow is a treasury workspace built for Tetheric Systems. SHOTT is a booking platform that runs five venues across Mumbai, Pune and Hyderabad. Both have a page of their own.",
    },
    prices: [
      { what: "A week of consultancy before you commit", price: $(CONSULT.price), time: wk(CONSULT.weeks) },
      { what: "Software for one team", price: $(SOFTWARE.price), time: wk(SOFTWARE.weeks) },
      { what: "Booking platform", price: $(PLATFORM.price), time: wk(PLATFORM.weeks) },
      { what: "SaaS product", price: $(SAAS.price), time: wk(SAAS.weeks) },
      { what: "An AI feature inside it", price: $(AIFEATURE.price), time: `adds ${wk(AIFEATURE.weeks)}` },
    ],
    preset: { base: "saas", addons: ["analytics"] },
    guide: "saas-mvp",
    fit: [
      "You know the first workflow the product has to do well.",
      "You would rather ship something small that is right than something large that is nearly right.",
      "You want the engineer who builds it to also write down how it works.",
    ],
    unfit: [
      "You need a team of engineers from day one. I work alone.",
      "You have not decided who the customer is. A week of consultancy is the better first step.",
      "You want a no-code prototype. I write the code.",
    ],
    notes: [
      "one-calculation-many-screens-seerflow",
      "provider-ingestion-normalized-facts-seerflow",
      "reconciliation-exceptions-seerflow",
      "ai-explains-backend-computes-seerflow",
      "rollback-safe-migrations-seerflow",
      "killed-mid-sync-page-cursor-seerflow",
    ],
    qa: [
      {
        q: "How much does it cost to hire a developer to build a SaaS MVP?",
        a: `Hitarth Desai quotes a SaaS product from about ${$(SAAS.price)} and ${wk(SAAS.weeks)}, and software for a single team from about ${$(SOFTWARE.price)}. An AI feature inside the product adds about ${$(AIFEATURE.price)}. These are indicative starting points; the fixed price comes with a written scope before work starts.`,
      },
      {
        q: "What SaaS products has Hitarth Desai built?",
        a: "SeerFlow, for Tetheric Systems: a treasury workspace for D2C brands in which the backend computes cash positions and reconciles payouts, and AI explains what moved. He also built SHOTT’s booking platform, which runs five venues with staff check-in and reports.",
      },
      {
        q: "Can one developer take a product from idea to launch?",
        a: "For a focused first version, yes. He designs it, builds the front end and the back end, launches it and hands it over. One person does all of the work, with no hand-offs.",
      },
      {
        q: "What stack does he use for SaaS products?",
        a: "It depends on the product. His web builds use Next.js, React and TypeScript with PostgreSQL or SQLite. His data and AI services use Python, FastAPI, PostgreSQL, Docker and async workers.",
      },
      {
        q: "Can he add AI to a SaaS product?",
        a: `Yes. An AI feature inside a product is quoted from about ${$(AIFEATURE.price)}. His rule, used in SeerFlow, is that the model explains and the backend computes, with a guardrail that rejects any number the data does not contain.`,
      },
      {
        q: "What happens after launch?",
        a: `The product is handed over and stays fully customisable. The care plan, at ${$(CARE)} a month, covers maintenance and upkeep, lead capture and follow-up, and a custom admin panel.`,
      },
    ],
    service: { type: "SaaS product development", from: SOFTWARE.price },
  },
  {
    slug: "ecommerce-developer",
    role: "e-commerce developer",
    label: "E-commerce developer",
    want: "store",
    title: "Hire an e-commerce developer for your store",
    desc: `Hire Hitarth Desai to build a custom online store: variants, stock, payments, shipping and invoices. Storefronts are quoted from about ${$(STORE.price)}.`,
    h1: { thin: "Hire an", solid: "e-commerce developer." },
    span: "storefront and back office, one system",
    lede: [
      `I build online stores where the storefront and the back office are one system: variants, stock, orders, payments, shipping and invoices. Fossae and BareNature are two you can visit today.`,
      `A custom storefront is quoted from about ${$(STORE.price)} and ${wk(STORE.weeks)}. An order desk for stock, orders and invoices adds about ${$(OPS.price)}. Both are indicative until there is a written scope.`,
    ],
    facts: [
      ["Role", "E-commerce developer"],
      ["Covers", "Storefront, checkout, order desk, analytics"],
      ["Works with", "Brands anywhere, remotely"],
      ["Engagement", "A scoped project"],
      ["Starts at", `${$(STORE.price)} for a storefront (indicative)`],
      ["Built with", "React · Node.js · PostgreSQL · Razorpay · Shiprocket"],
    ],
    scopes: [
      {
        name: "A storefront in your brand’s own design",
        text: "Fossae opens on a WebGL scene for its first collection. BareNature tells six ingredient stories. Every store is designed from scratch, with no theme underneath.",
      },
      {
        name: "A checkout the server controls",
        text: "Prices are calculated on the server, so what a customer pays is what you set. BareNature’s checkout runs this way.",
      },
      {
        name: "Payments and shipping",
        text: "On Fossae, Razorpay payment events and Shiprocket fulfilment are wired into the stock and order tools.",
      },
      {
        name: "An order desk for your staff",
        text: `Stock, orders and customers in one place. BareNature’s staff download GST invoices as PDFs from theirs. It adds about ${$(OPS.price)}.`,
      },
      {
        name: "Accounts for returning customers",
        text: "Customer accounts, a bag, and orders a customer can come back to, as on Fossae.",
      },
      {
        name: "Analytics you own",
        text: "First-party reports from campaign to checkout, with GA4 loaded only after a visitor consents.",
      },
    ],
    proof: {
      ids: ["fossae", "barenature"],
      title: "Two stores you can visit.",
      text: "Fossae is a fashion storefront with merchant tools. BareNature is a storefront for two brands from one kitchen, with a staff desk and a separate path for corporate gifting. Open either case for the screens and the stack.",
    },
    prices: [
      { what: "Storefront", price: $(STORE.price), time: wk(STORE.weeks) },
      { what: "Order desk: stock, orders, invoices", price: $(OPS.price), time: `adds ${wk(OPS.weeks)}` },
      { what: "Accounts and login", price: $(addon("accounts").price), time: `adds ${wk(addon("accounts").weeks)}` },
      { what: "First-party analytics and funnel reports", price: $(addon("analytics").price), time: `adds ${wk(addon("analytics").weeks)}` },
      { what: "Care plan, each month", price: $(CARE), time: "monthly", fixed: true },
    ],
    preset: { base: "store", addons: ["accounts", "ops", "analytics"] },
    guide: "ecommerce-website",
    fit: [
      "Your brand has a look that a theme cannot hold.",
      "Your operations do not fit a plugin: variants, gifting, invoices, couriers.",
      "You sell in India and need Razorpay, Shiprocket and GST invoices to work together.",
    ],
    unfit: [
      "You want the cheapest possible store live this week. A hosted platform with a theme will serve you better.",
      "You need a marketplace with thousands of sellers.",
      "You need a large team at once. I work alone.",
    ],
    notes: ["delivered-is-not-paid-cod-seerflow", "one-payout-per-utr-seerflow", "returned-item-cost-back-on-shelf-seerflow", "title-is-a-label-product-identity-seerflow"],
    qa: [
      {
        q: "How much does it cost to hire an e-commerce developer?",
        a: `Hitarth Desai quotes a custom storefront from about ${$(STORE.price)} and ${wk(STORE.weeks)}. An order desk for stock, orders and invoices adds about ${$(OPS.price)}. These are indicative starting points; the fixed price comes with a written scope before work starts.`,
      },
      {
        q: "Which online stores has he built?",
        a: "Fossae, a fashion storefront with variants, customer accounts, Razorpay payments, Shiprocket fulfilment and consent-gated analytics, and BareNature, a storefront for two brands from one kitchen, with server-calculated checkout, a staff desk, GST invoices as PDFs and a quote path for corporate gifting.",
      },
      {
        q: "Does he integrate Razorpay and Shiprocket?",
        a: "Yes. On Fossae, Razorpay payment events and Shiprocket fulfilment are wired into the stock and order tools.",
      },
      {
        q: "Should I use a hosted platform or a custom store?",
        a: "A hosted platform is the right choice when one of its themes fits your brand and its apps fit how you operate. A custom store earns its cost when the design, the checkout rules or the back office have to be your own.",
      },
      {
        q: "Can my staff manage stock and orders themselves?",
        a: "Yes. The order desk gives staff stock, orders and customers in one place. On BareNature they also download GST invoices as PDFs.",
      },
      {
        q: "Who looks after the store after launch?",
        a: `The store is handed over and stays fully customisable. The care plan, at ${$(CARE)} a month, covers maintenance and upkeep, lead capture and follow-up, and a custom admin panel.`,
      },
    ],
    service: { type: "E-commerce website development", from: STORE.price },
  },
  {
    slug: "web-developer-surat",
    role: "website developer in Surat",
    label: "Website developer in Surat",
    want: "websites",
    title: "Website developer in Surat, Gujarat",
    desc: `Hitarth Desai is a website developer in Surat, Gujarat. A one-page site is a fixed ${rs(LANDING.price)} (${$(LANDING.price)}); stores, company sites and software are quoted.`,
    h1: { thin: "Website developer", solid: "in Surat." },
    span: "21.17° N, 72.83° E",
    lede: [
      `I am Hitarth Desai, a website developer and AI systems engineer based in Surat, Gujarat. I design and build websites, online stores and software for businesses here, across India and abroad.`,
      `A one-page website is a fixed ${rs(LANDING.price)} (${$(LANDING.price)}). Looking after it afterwards is ${rs(CARE)} a month (${$(CARE)}). Anything larger is scoped first and quoted. Taxes are not included.`,
    ],
    facts: [
      ["Based in", "Surat, Gujarat, India"],
      ["Builds", "Websites, stores, software, AI systems"],
      ["Works with", "Surat, the rest of India, and abroad"],
      ["Prices in", "Rupees or US dollars"],
      ["Starts at", `${rs(LANDING.price)} for one page (fixed)`],
      ["Also handles", "Razorpay · Shiprocket · GST invoices"],
    ],
    scopes: [
      {
        name: "A website for your company",
        text: `Shah Business Ventures, a family office in Surat since 1981, has six businesses on one site with a property footprint you can browse. A company site starts at about ${lakh(SITE.price)}.`,
      },
      {
        name: "An online store that takes Indian payments",
        text: `Razorpay, Shiprocket and GST invoices working together, as on Fossae and BareNature. A storefront starts at about ${lakh(STORE.price)}.`,
      },
      {
        name: "Bookings and tickets",
        text: `SHOTT takes bookings for five venues in Mumbai, Pune and Hyderabad, and issues a signed QR ticket for each one. A booking platform starts at about ${lakh(PLATFORM.price)}.`,
      },
      {
        name: "More than one language",
        text: `My concept site for the emcee Pooja Naik switches between English, Hindi and Gujarati from the nav. Each extra language adds about ${rs(pricing.perLanguage)}.`,
      },
      {
        name: "A desk for your office",
        text: "Reaxon Innovations has a pharmaceutical catalogue in front, and a desk behind it where staff review enquiries and job applications by status.",
      },
      {
        name: "Someone to look after it",
        text: `The care plan is ${rs(CARE)} a month: maintenance and upkeep, leads captured and followed up, and an admin panel shaped around how you work.`,
      },
    ],
    proof: {
      ids: ["shahbv", "fossae", "barenature", "shott"],
      title: "Built from Surat.",
      text: "One Surat family office, two Indian storefronts and a booking platform running in three cities. Each card opens the full case.",
    },
    prices: [
      { what: "One-page website", price: `${rs(LANDING.price)} · ${$(LANDING.price)}`, time: wk(LANDING.weeks), fixed: true },
      { what: "Company site", price: `${rs(SITE.price)} · ${$(SITE.price)}`, time: wk(SITE.weeks) },
      { what: "Online store", price: `${rs(STORE.price)} · ${$(STORE.price)}`, time: wk(STORE.weeks) },
      { what: "Booking platform", price: `${rs(PLATFORM.price)} · ${$(PLATFORM.price)}`, time: wk(PLATFORM.weeks) },
      { what: "Care plan, each month", price: `${rs(CARE)} · ${$(CARE)}`, time: "monthly", fixed: true },
    ],
    preset: { base: "site", addons: ["cms"] },
    guide: "website",
    fit: [
      "You want a site that does not look like every other business in the city.",
      "You sell online and need payments, couriers and invoices to agree with each other.",
      "You want one person to answer for it, from the design to the server.",
    ],
    unfit: [
      "You want the lowest quote in the market. A template shop will be cheaper.",
      "You want a theme installed. Everything here is built from scratch.",
      "You need a large team at once. I work alone.",
    ],
    notes: ["delivered-is-not-paid-cod-seerflow", "one-payout-per-utr-seerflow", "signed-edge-relay-seerflow"],
    qa: [
      {
        q: "How much does a website cost in Surat?",
        a: `With Hitarth Desai, a one-page website is a fixed ${rs(LANDING.price)} (${$(LANDING.price)}). A company site is quoted from about ${lakh(SITE.price)} and an online store from about ${lakh(STORE.price)}. The larger figures are indicative starting points, and taxes are not included.`,
      },
      {
        q: "Has he built websites for businesses in Surat?",
        a: "Yes. Shah Business Ventures, a family office in Surat since 1981, is his build: six businesses on one site, with a property footprint you can browse and listings that open in context.",
      },
      {
        q: "Can he build a website in Gujarati and Hindi?",
        a: `Yes. A site can be built in more than one language, and each extra language adds about ${rs(pricing.perLanguage)}. His concept site for the emcee Pooja Naik switches between English, Hindi and Gujarati.`,
      },
      {
        q: "Can he set up Razorpay, courier integration and GST invoices?",
        a: "Yes. Fossae uses Razorpay payment events and Shiprocket fulfilment wired into stock and orders, and BareNature’s staff download GST invoices as PDFs.",
      },
      {
        q: "Does he only work with clients in Surat?",
        a: "No. He is based in Surat and works remotely with clients across India and abroad. Fixed prices are set in US dollars and shown in rupees as well.",
      },
      {
        q: "How do I get in touch?",
        a: "Use the form on the Contact page, or message him on LinkedIn. A few lines about what you need is enough to start.",
      },
    ],
    service: { type: "Website design and development", from: LANDING.price },
    local: true,
  },
];

export const hireBySlug = (slug: string) => hires.find((h) => h.slug === slug);
/* What the enquiry form is told when someone arrives from one of these pages: the page, then the box to tick. */
export const hireFrom = (h: Hire) => `hire:${h.slug};${h.want}`;

/* The index sheet. */
export const HIRE_TITLE = "Hire Hitarth Desai: AI engineer and web developer";
export const HIRE_DESC = `Hire Hitarth Desai for an AI system, a Next.js build, a SaaS product or an online store. One engineer, and a fixed price in writing before work starts.`;

export const HIRE_QA: Qa[] = [
  {
    q: "How do I hire Hitarth Desai?",
    a: "Send a few lines through the form on the Contact page, or message him on LinkedIn. He replies by email with questions or with a scope, and you get a fixed price before any work starts.",
  },
  {
    q: "Is Hitarth Desai a freelancer or an agency?",
    a: "Neither word fits exactly. He is one independent engineer who takes client projects alongside his work at InfraDock AI. Every project is designed and built by him, with no templates and no hand-offs.",
  },
  {
    q: "What can I hire him for?",
    a: "AI systems and AI features, websites and web apps in Next.js and React, SaaS products, online stores, software for a single team, and consultancy by the week.",
  },
  {
    q: "What does it cost to hire him?",
    a: `A one-page landing page is a fixed ${$(LANDING.price)} and the care plan is ${$(CARE)} a month. Everything else is scoped first: a company site from about ${$(SITE.price)}, an online store from about ${$(STORE.price)}, an AI system from about ${$(AI.price)} and a SaaS product from about ${$(SAAS.price)}. Those are indicative starting points.`,
  },
  {
    q: "Does he work with clients outside India?",
    a: "Yes. He is based in Surat, India, and works remotely with teams anywhere, on a scoped project or a few days a week. Prices are in US dollars.",
  },
  {
    q: "Can he work inside an existing team?",
    a: "Yes. He works remotely with teams anywhere, either on a scoped project or for a few days a week.",
  },
];

export { INDICATIVE };
