import { caseById } from "./cases";
import type { PriceRow } from "./hire";
import { computeQuote, money, presetQuote } from "./pricing";
import { RUN, runMonthly } from "./run";
import type { Qa } from "./seo";
import { pricing, type Preset } from "./site";

/*
  The cost guides: one page per question a buyer types ("how much does an AI agent cost").
  Each opens with the answer, then shows what moves it, then works it out on builds that exist.

  Rules for this file:
  - Every price is read from `pricing` in lib/site.ts, the same numbers the quote builder adds up. These are
    Hitarth's prices, and the pages say so: nothing here is a market average, because there is no survey behind one.
  - Only the landing page and the care plan are fixed. Everything else is called indicative wherever it appears.
  - The running-cost example uses made-up traffic and example token prices, labelled as examples, and the visitor
    can replace every one of them.
*/

const base = (id: string) => pricing.bases.find((b) => b.id === id)!;
const addon = (id: string) => pricing.addons.find((a) => a.id === id)!;
const $ = (usd: number) => money(usd);
const wk = (n: number) => `about ${n} week${n === 1 ? "" : "s"}`;
const plus = (id: string) => `+ ${$(addon(id).price)}`;

const LANDING = base("landing");
const SITE = base("site");
const STORE = base("store");
const PLATFORM = base("platform");
const SOFTWARE = base("software");
const SAAS = base("saas");
const AI = base("ai");
const CONSULT = base("consult");
const AIFEATURE = addon("aifeature");
const CARE = pricing.care.perMonth;
const RUSH = `× ${pricing.rushMultiplier}`;

/* What a build like one of the nine would be quoted at today, line by line. */
export function worked(id: string) {
  const c = caseById(id)!;
  const r = computeQuote(presetQuote(c.preset));
  return { c, lines: r.lines, total: r.build, weeks: r.weeks };
}
const like = (id: string) => $(worked(id).total);

/* When the figures on these pages were last checked against lib/site.ts. Shown on each guide and given to search engines. */
export const COST_UPDATED = "2027-01-01";

export type Driver = { op: "+" | "×" | "="; name: string; text: string; amount?: string };
export type Cost = {
  slug: string;
  /* The thing being priced, short, for lists: "An AI agent". */
  label: string;
  /* Which box the enquiry form ticks for someone arriving from this page. */
  want: string;
  title: string;
  desc: string;
  h1: string;
  /* The figure on the display, and the words around it. */
  lcd: { usd: number; over: string; under: string };
  /* The answer in one paragraph, then what kind of answer it is. */
  answer: string;
  intro: string;
  rows: PriceRow[];
  drivers: Driver[];
  /* Client builds this is worked out on, by id. */
  examples: { id: string; text: string }[];
  /* Show the running-cost calculator. */
  running?: boolean;
  less: { name: string; text: string }[];
  qa: Qa[];
  /* The hire page that goes with it, and what the quote builder opens on. */
  hire: string;
  preset: Preset;
  notes: string[];
};

export const costs: Cost[] = [
  {
    slug: "ai-agent",
    label: "An AI agent",
    want: "ai-systems",
    title: "How much does an AI agent cost to build?",
    desc: `An AI agent costs from about ${$(AI.price)} to build with Hitarth Desai, or about ${$(AIFEATURE.price)} as one feature in a product you run. Work out the monthly running cost here.`,
    h1: "How much does an AI agent cost?",
    lcd: { usd: AI.price, over: "From · indicative", under: "to build a first AI system" },
    answer: `Building an AI agent with me starts at about ${$(AI.price)} and ${wk(AI.weeks)} for a first production system, or about ${$(AIFEATURE.price)} to add one AI feature to a product you already run. Running it is a separate bill of model tokens, hosting and monitoring, and the calculator on this page works that out from your own traffic.`,
    intro:
      "These are my prices, not a market survey. An agent is a language model in a loop with tools, and most of what you pay for is not the loop. It is everything that decides whether the loop can be trusted.",
    rows: [
      { what: "A week of consultancy, to find out if you need one", price: $(CONSULT.price), time: wk(CONSULT.weeks) },
      { what: "One AI feature inside an existing product", price: $(AIFEATURE.price), time: `adds ${wk(AIFEATURE.weeks)}` },
      { what: "A first AI system", price: $(AI.price), time: wk(AI.weeks) },
      { what: "A SaaS product with an AI feature in it", price: $(SAAS.price + AIFEATURE.price), time: wk(SAAS.weeks + AIFEATURE.weeks) },
    ],
    drivers: [
      {
        op: "×",
        name: "How wrong it is allowed to be",
        text: "A drafting assistant can be wrong, and a person fixes it. An agent that moves money or files a claim cannot. Validation, confidence scores and a review queue are most of the build.",
      },
      {
        op: "+",
        name: "Every tool it can call",
        text: "Each tool is an integration with its own failures: sign-in, rate limits, half an answer. Three tools is a small project. Fifteen is a platform.",
      },
      {
        op: "+",
        name: "The evaluation set",
        text: "You cannot tell whether a change helped without a test set built from real cases. Building one is real work, and it is the part that keeps paying back.",
      },
      {
        op: "+",
        name: "The data it reads",
        text: "Clean data from an API is cheap to work with. Scanned PDFs, spreadsheets nobody owns and feeds that change shape are not.",
      },
      {
        op: "+",
        name: "Who checks its work",
        text: "A screen where a person approves, corrects or rejects what it did. That screen is also where your next test cases come from.",
      },
      {
        op: "×",
        name: "Traffic",
        text: "The cost to build barely moves with volume. The cost to run moves with every request, which is why it gets its own sum below.",
      },
    ],
    examples: [
      {
        id: "seerflow",
        text: "SeerFlow is a SaaS product with an AI feature inside it. Backend services compute the figures, the model explains them, and a numeric guardrail rejects any amount the data does not contain.",
      },
    ],
    running: true,
    less: [
      { name: "Start with one job", text: "An agent that does one job can be tested. A general assistant cannot, and you pay for that in every change afterwards." },
      { name: "Use the smallest model that passes", text: "Once there is an evaluation set, choosing a model stops being an opinion. When the cheaper one passes, it is the right one." },
      { name: "Let code do the arithmetic", text: "Lookups and sums belong in the backend, and the model explains the result. It is cheaper per request, and it removes a whole kind of wrong answer." },
      { name: "Cap the retries", text: "A retry budget stops one bad document from being paid for ten times over." },
      { name: "Skip the agent", text: "If the steps are known in advance, a pipeline with one or two model calls is cheaper to build, run and test than an agent that chooses its own steps." },
    ],
    qa: [
      {
        q: "How much does it cost to build an AI agent?",
        a: `With Hitarth Desai, a first AI system is quoted from about ${$(AI.price)} and ${wk(AI.weeks)}, and one AI feature inside an existing product from about ${$(AIFEATURE.price)}. These are his indicative starting prices, not a market average; the fixed price comes with a written scope before work starts.`,
      },
      {
        q: "How much does an AI agent cost to run each month?",
        a: `Multiply requests per month by the model calls each request makes, then by the tokens each call reads and writes at your provider’s price per million tokens. With this page’s example figures (${RUN.perDay} requests a day, ${RUN.calls} model calls each, ${RUN.tokIn.toLocaleString("en-US")} tokens in and ${RUN.tokOut} out per call, at example prices of $${RUN.priceIn} and $${RUN.priceOut} per million tokens) that is about ${$(runMonthly(RUN))} a month. Hosting and monitoring are on top.`,
      },
      {
        q: "Why do quotes for AI agents vary so much?",
        a: "Because the loop itself is the small part. The price follows how wrong the agent is allowed to be, how many tools it calls, whether an evaluation set exists, how clean its data is, and whether people need a screen to check its work.",
      },
      {
        q: "Is it cheaper to add AI to an existing product than to build a new system?",
        a: `Usually. In Hitarth Desai’s quote builder an AI feature inside an existing product starts at about ${$(AIFEATURE.price)}, against about ${$(AI.price)} for a first AI system, because the product’s data, accounts and screens already exist.`,
      },
      {
        q: "How long does it take to build an AI agent?",
        a: `As indicative timelines from his quote builder: ${wk(AI.weeks)} for a first AI system, and ${wk(AIFEATURE.weeks)} more for one AI feature added to a product.`,
      },
      {
        q: "Do I need an agent at all?",
        a: `Often not. If the steps are known in advance, a pipeline with one or two model calls is cheaper, faster and easier to test than an agent that decides its own steps. A week of consultancy, from about ${$(CONSULT.price)}, is enough to find out.`,
      },
    ],
    hire: "ai-engineer",
    preset: { base: "ai", addons: [] },
    notes: ["beyond-prompt-engineering-ai-systems-layer", "backpressure-retry-budgets-llm-services", "synthetic-data-eval-sets-llm", "ai-explains-backend-computes-seerflow"],
  },
  {
    slug: "website",
    label: "A website",
    want: "websites",
    title: "How much does a website cost in 2027?",
    desc: `A one-page website is a fixed ${$(LANDING.price)} with Hitarth Desai. A company site starts at about ${$(SITE.price)} and an online store at about ${$(STORE.price)}. See what moves the price.`,
    h1: "How much does a website cost in 2027?",
    lcd: { usd: LANDING.price, over: "Fixed", under: "for a one-page website, designed and built from scratch" },
    answer: `A one-page website is a fixed ${$(LANDING.price)} with me, designed and built from scratch in ${wk(LANDING.weeks)}. A company site starts at about ${$(SITE.price)}, an online store at about ${$(STORE.price)} and a booking platform at about ${$(PLATFORM.price)}. The care plan, for upkeep after launch, is ${$(CARE)} a month and optional.`,
    intro:
      "These are my prices, not an industry average. The one-page price and the care plan are fixed. Every other figure is where a quote starts before the scope is written, and the keys below are what move it.",
    rows: [
      { what: "One-page website", price: $(LANDING.price), time: wk(LANDING.weeks), fixed: true },
      { what: "Company site", price: $(SITE.price), time: wk(SITE.weeks) },
      { what: "Online store", price: $(STORE.price), time: wk(STORE.weeks) },
      { what: "Booking platform", price: $(PLATFORM.price), time: wk(PLATFORM.weeks) },
      { what: "Care plan, each month", price: $(CARE), time: "monthly", fixed: true },
    ],
    drivers: [
      { op: "+", name: "Each page with its own layout", amount: `+ ${$(pricing.perPage)}`, text: "A page that reuses a layout is content. A page that needs its own design is work." },
      { op: "+", name: "A 3D or canvas scene", amount: plus("scene"), text: "An opening that is drawn live, like the ink house on Grassroot’s site that turns to stone as you move across it." },
      { op: "+", name: "Scroll-driven storytelling", amount: plus("story"), text: "Sections that play as you scroll, like the plate that builds itself on the Arytrains site." },
      { op: "+", name: "An admin panel for your content", amount: plus("cms"), text: "So changing words, pictures and prices does not need a developer." },
      { op: "+", name: "Accounts and login", amount: plus("accounts"), text: "Anything a visitor signs in to: a coach login, a customer area, a staff desk." },
      { op: "+", name: "Online payments", amount: plus("pay"), text: "Taking money on the site. On an online store this is already part of the price." },
      { op: "+", name: "Each extra language", amount: `+ ${$(pricing.perLanguage)}`, text: "A second or third language, switched from the nav." },
      { op: "×", name: "Rush", amount: RUSH, text: "A quarter more on the build, and the timeline comes down by about 30%." },
    ],
    examples: [
      { id: "grassroot", text: "One page for an architecture studio, with a live drawing for a hero and a walk through the house as you scroll." },
      { id: "arytrains", text: "One page for a fitness coach, with scroll-driven sections and a login for the coach." },
      { id: "reaxon", text: "A company site for a pharmaceutical catalogue, with extra page layouts and a panel for the team." },
      { id: "shahbv", text: "A company site for a family office: six businesses, WebGL scenes and a property footprint you can browse." },
    ],
    less: [
      { name: "Start with one page", text: `One page at a fixed ${$(LANDING.price)}. Grow it when it has earned the next one.` },
      { name: "Reuse layouts", text: "Ten pages on two layouts cost far less than ten pages with a layout each." },
      { name: "Bring your own words", text: `Copywriting is a line on the quote (${plus("copy")}). If your words are ready, it comes off.` },
      { name: "Leave time", text: "Rush adds a quarter to the build. The ordinary timeline does not." },
      { name: "Give the site one job", text: "A site with one job needs fewer pages than a site trying to say everything." },
    ],
    qa: [
      {
        q: "How much does a website cost in 2027?",
        a: `With Hitarth Desai, a one-page website is a fixed ${$(LANDING.price)}. A company site is quoted from about ${$(SITE.price)}, an online store from about ${$(STORE.price)} and a booking platform from about ${$(PLATFORM.price)}. The larger figures are his indicative starting prices, not a market average.`,
      },
      {
        q: "Why is one page a fixed price and everything else quoted?",
        a: "One page has a known shape. Anything larger depends on its pages, features and content, so it is scoped first. The figures on this page are starting points, and they become a fixed price once there is a written scope.",
      },
      {
        q: "What does a website cost per month after launch?",
        a: `The build is a one-off price, not a subscription: the site is built, launched and handed over, and it stays fully customisable. Upkeep is optional. Hitarth Desai’s care plan is ${$(CARE)} a month and covers maintenance and upkeep, capturing and following up leads, and a custom admin panel.`,
      },
      {
        q: "How long does a website take to build?",
        a: `As indicative timelines from his quote builder: ${wk(LANDING.weeks)} for one page, ${wk(SITE.weeks)} for a company site and ${wk(STORE.weeks)} for an online store. Add-ons lengthen it, and a rush shortens it.`,
      },
      {
        q: `Is a ${$(LANDING.price)} website a template?`,
        a: "No. The one-page site is designed and built from scratch around what you sell, with no template underneath, and it is built, launched and handed over.",
      },
      {
        q: "Do the prices include tax?",
        a: "No. Taxes are not included in any of the prices on this site.",
      },
    ],
    hire: "nextjs-developer",
    preset: { base: "site", addons: ["cms"] },
    notes: [],
  },
  {
    slug: "saas-mvp",
    label: "A SaaS MVP",
    want: "saas",
    title: "How much does a SaaS MVP cost to build?",
    desc: `A SaaS MVP is quoted from about ${$(SAAS.price)} and ${wk(SAAS.weeks)} by Hitarth Desai. See what moves the price, worked out on SeerFlow and SHOTT.`,
    h1: "How much does a SaaS MVP cost?",
    lcd: { usd: SAAS.price, over: "From · indicative", under: "to build the first version of a SaaS product" },
    answer: `A SaaS MVP is quoted from about ${$(SAAS.price)} and ${wk(SAAS.weeks)} with me. An AI feature inside it adds about ${$(AIFEATURE.price)}, and first-party analytics about ${$(addon("analytics").price)}. Software for a single business starts lower, at about ${$(SOFTWARE.price)}.`,
    intro:
      "These are my prices, not a survey. What you pay for in a first version is not the number of screens. It is the one workflow the product exists for, working correctly on real data.",
    rows: [
      { what: "A week of consultancy before you commit", price: $(CONSULT.price), time: wk(CONSULT.weeks) },
      { what: "Software for one business", price: $(SOFTWARE.price), time: wk(SOFTWARE.weeks) },
      { what: "Booking platform", price: $(PLATFORM.price), time: wk(PLATFORM.weeks) },
      { what: "SaaS product", price: $(SAAS.price), time: wk(SAAS.weeks) },
      { what: "An AI feature inside it", price: $(AIFEATURE.price), time: `adds ${wk(AIFEATURE.weeks)}` },
    ],
    drivers: [
      {
        op: "×",
        name: "How right the numbers have to be",
        text: "A to-do list can be roughly right. A product that reports money cannot. SeerFlow has fixed rules for settlement math, and a test that blocks a release when a page does its own arithmetic.",
      },
      {
        op: "+",
        name: "Every system it has to talk to",
        text: "Each gateway, courier or storefront is an adapter with its own failures. SeerFlow has one adapter contract for nearly twenty of them.",
      },
      { op: "+", name: "Each kind of user", text: "Owner, staff, customer: every role is its own screens, and its own rules about who may see what." },
      { op: "+", name: "Online payments", amount: plus("pay"), text: "Taking money inside the product." },
      { op: "+", name: "Bookings and QR tickets", amount: plus("booking"), text: "Timed slots, capacity and a ticket staff can check, as on SHOTT." },
      { op: "+", name: "First-party analytics", amount: plus("analytics"), text: "Funnel reports from your own data." },
      { op: "+", name: "An AI feature", amount: plus("aifeature"), text: "A model that explains what the backend computed, with a guardrail on every number." },
      { op: "×", name: "Rush", amount: RUSH, text: "A quarter more on the build, and the timeline comes down by about 30%." },
    ],
    examples: [
      { id: "seerflow", text: "A treasury workspace for D2C brands: the backend computes cash positions and reconciles payouts, and AI explains what moved." },
      { id: "shott", text: "A booking platform for five venues, with server-checked quotes, signed QR tickets, staff check-in and reports." },
    ],
    less: [
      { name: "Build one workflow end to end", text: "One path a customer can finish is worth more than five that almost work." },
      { name: "Be your own first customer", text: `If the first user is your own team, software for one business (from about ${$(SOFTWARE.price)}) gets you there for less than a product with sign-ups.` },
      { name: "Leave the AI for version two", text: `Unless it is the product. It adds about ${$(AIFEATURE.price)}, and it is easier to add once the data underneath is right.` },
      { name: "Spend a week deciding", text: `A week of consultancy (from about ${$(CONSULT.price)}) costs less than building the wrong thing for ${SAAS.weeks} weeks.` },
    ],
    qa: [
      {
        q: "How much does it cost to build a SaaS MVP?",
        a: `With Hitarth Desai, a SaaS product is quoted from about ${$(SAAS.price)} and ${wk(SAAS.weeks)}. A build like SeerFlow, with analytics and an AI feature, would be quoted at about ${like("seerflow")} today. These are his indicative prices, not a market average.`,
      },
      {
        q: "How long does a SaaS MVP take to build?",
        a: `About ${SAAS.weeks} weeks as an indicative timeline for the product itself. Add-ons lengthen it: an AI feature adds ${wk(AIFEATURE.weeks)}, for example.`,
      },
      {
        q: "What is the difference between software and a SaaS product in these prices?",
        a: `In Hitarth Desai’s quote builder, software is built for one business and starts at about ${$(SOFTWARE.price)}. A SaaS product is built for many customers and starts at about ${$(SAAS.price)}.`,
      },
      {
        q: "Why do SaaS quotes vary so much?",
        a: "The price follows how correct the product’s numbers have to be, how many outside systems it talks to, how many kinds of user it has, and whether it takes payments or includes an AI feature. Screen count matters much less than people expect.",
      },
      {
        q: "What does a SaaS product cost to run after launch?",
        a: `Hosting, a database and any paid services it calls, which grow with usage, plus upkeep. Hitarth Desai’s care plan for upkeep is ${$(CARE)} a month and optional.`,
      },
      {
        q: "Can an AI feature be added later?",
        a: `Yes. An AI feature inside an existing product is quoted from about ${$(AIFEATURE.price)}, and it is easier to add once the data underneath is correct.`,
      },
    ],
    hire: "saas-developer",
    preset: { base: "saas", addons: ["analytics"] },
    notes: ["one-calculation-many-screens-seerflow", "provider-ingestion-normalized-facts-seerflow", "reconciliation-exceptions-seerflow"],
  },
  {
    slug: "ecommerce-website",
    label: "An e-commerce website",
    want: "store",
    title: "How much does an e-commerce website cost?",
    desc: `A custom online store is quoted from about ${$(STORE.price)} by Hitarth Desai. Builds like Fossae and BareNature come to about ${like("fossae")} and ${like("barenature")}. See each line.`,
    h1: "How much does an e-commerce website cost?",
    lcd: { usd: STORE.price, over: "From · indicative", under: "for a custom storefront, payments included" },
    answer: `A custom online store is quoted from about ${$(STORE.price)} and ${wk(STORE.weeks)} with me, payments included. With customer accounts, an order desk and analytics, builds like Fossae and BareNature would be quoted at about ${like("fossae")} and ${like("barenature")} today. The care plan, for upkeep after launch, is ${$(CARE)} a month and optional.`,
    intro:
      "These are my prices for a custom store, not an average across the market. If a hosted platform and one of its themes fit your brand and your operations, that will cost less, and it is the right choice.",
    rows: [
      { what: "Storefront", price: $(STORE.price), time: wk(STORE.weeks) },
      { what: "Accounts and login", price: $(addon("accounts").price), time: `adds ${wk(addon("accounts").weeks)}` },
      { what: "Order desk: stock, orders, invoices", price: $(addon("ops").price), time: `adds ${wk(addon("ops").weeks)}` },
      { what: "First-party analytics and funnel reports", price: $(addon("analytics").price), time: `adds ${wk(addon("analytics").weeks)}` },
      { what: "Care plan, each month", price: $(CARE), time: "monthly", fixed: true },
    ],
    drivers: [
      { op: "=", name: "Online payments", amount: "included", text: "Payments are part of a storefront. The quote builder does not charge for them separately." },
      { op: "+", name: "Accounts and login", amount: plus("accounts"), text: "Customers who can sign in, keep a bag and come back to their orders." },
      { op: "+", name: "An order desk", amount: plus("ops"), text: "Stock, orders, customers and invoices for your staff, in one place." },
      { op: "+", name: "First-party analytics", amount: plus("analytics"), text: "Reports from campaign to checkout that you own, with GA4 only after consent." },
      { op: "+", name: "A 3D or canvas scene", amount: plus("scene"), text: "An opening that is drawn live. Fossae’s first collection sits behind one." },
      { op: "+", name: "Scroll-driven storytelling", amount: plus("story"), text: "Sections that play as you scroll, for the story behind the product." },
      {
        op: "×",
        name: "How unusual your operations are",
        text: "Variants, gifting quotes, GST invoices, couriers: every rule your business has is a rule the store has to keep.",
      },
      { op: "×", name: "Rush", amount: RUSH, text: "A quarter more on the build, and the timeline comes down by about 30%." },
    ],
    examples: [
      { id: "fossae", text: "A fashion storefront: variants, a bag and accounts, Razorpay and Shiprocket wired into stock and orders, and consent-gated analytics." },
      { id: "barenature", text: "Two brands from one kitchen: server-calculated checkout, a staff desk with GST invoices as PDFs, and a quote path for corporate gifting." },
    ],
    less: [
      { name: "Use a hosted platform if it fits", text: "When a theme holds your brand and the apps match how you work, that is the cheaper and better answer." },
      { name: "Keep the catalogue simple", text: "Every kind of variant is more work in the storefront, in the stock and on the invoice." },
      { name: "Open on photographs", text: `A live scene is a line on the quote (${plus("scene")}). A store can open on good photographs instead.` },
      { name: "Bring your own words", text: `Copywriting is a line on the quote too (${plus("copy")}). If your product copy is ready, it comes off.` },
      { name: "Leave time", text: "Rush adds a quarter to the build." },
    ],
    qa: [
      {
        q: "How much does an e-commerce website cost?",
        a: `With Hitarth Desai, a custom online store is quoted from about ${$(STORE.price)} and ${wk(STORE.weeks)}, payments included. An order desk adds about ${$(addon("ops").price)}, accounts about ${$(addon("accounts").price)} and analytics about ${$(addon("analytics").price)}. These are his indicative prices, not a market average.`,
      },
      {
        q: "What would a store like Fossae or BareNature cost?",
        a: `As indicative quotes today: about ${like("fossae")} for a build like Fossae and about ${like("barenature")} for one like BareNature. Each is a storefront with customer accounts, an order desk and analytics.`,
      },
      {
        q: "Are online payments included in the price?",
        a: "Yes. In his quote builder, payments are part of the storefront price. Fossae, for example, runs on Razorpay payment events.",
      },
      {
        q: "Is a custom store worth it over a hosted platform?",
        a: "A hosted platform is the right choice when one of its themes fits your brand and its apps fit how you operate. A custom store earns its cost when the design, the checkout rules or the back office have to be your own.",
      },
      {
        q: "How long does an online store take to build?",
        a: `About ${STORE.weeks} weeks for the storefront as an indicative timeline. A build like Fossae, with accounts, an order desk and analytics, comes to about ${worked("fossae").weeks} weeks.`,
      },
      {
        q: "What does a store cost each month after launch?",
        a: `The care plan is ${$(CARE)} a month and optional: the store is handed over and stays fully customisable. Payment gateways and couriers charge their own fees on top.`,
      },
    ],
    hire: "ecommerce-developer",
    preset: { base: "store", addons: ["accounts", "ops", "analytics"] },
    notes: ["delivered-is-not-paid-cod-seerflow", "one-payout-per-utr-seerflow"],
  },
];

export const costBySlug = (slug: string) => costs.find((c) => c.slug === slug);
export const costFrom = (c: Cost) => `cost:${c.slug};${c.want}`;
