/** What is on offer, and the two fixed-price plans. Read by the home page, /services and /pricing. */

export type Service = { key: string; name: string; line: string; body: string; points: string[]; image: string; alt: string };

export const SERVICES: Service[] = [
  {
    key: "consultancy",
    name: "Consultancy",
    line: "A second engineer on the hard question.",
    body: "An audit of what you already have, a plan for what you want next, or one difficult problem looked at properly before you commit budget to it.",
    points: ["System and code audits", "AI and data strategy", "Scoping and estimates"],
    image: "/media/specimens/svc-consultancy.webp",
    alt: "A steel bar balanced on a black sphere, a cube on one end and a ball on the other.",
  },
  {
    key: "websites",
    name: "Websites",
    line: "Fully custom. No templates.",
    body: "Landing pages, company sites, catalogues and storefronts, designed and built from scratch around the brand, with an admin panel so you can run it yourself.",
    points: ["Landing pages and company sites", "Storefronts and catalogues", "A custom admin panel"],
    image: "/media/specimens/svc-websites.webp",
    alt: "Three window frames standing in a row: one steel, one red, one black.",
  },
  {
    key: "software",
    name: "Software",
    line: "Tools built around how you already work.",
    body: "Internal tools, dashboards, operations systems, automations and integrations. Custom software for the parts of the business a spreadsheet has outgrown.",
    points: ["Internal tools and dashboards", "Automations and integrations", "Web apps"],
    image: "/media/specimens/svc-software.webp",
    alt: "Two meshed gears, the larger one toothed in red.",
  },
  {
    key: "saas",
    name: "SaaS products",
    line: "From the first screen to production.",
    body: "The product, the application under it and the infrastructure it runs on. SeerFlow, a cash-flow product for D2C brands, is one of mine.",
    points: ["Product design and build", "Accounts, data and background jobs", "Deployed and looked after"],
    image: "/media/specimens/svc-saas.webp",
    alt: "Three stacks of steel discs, three, five and eight high, with red discs among them.",
  },
  {
    key: "ai-systems",
    name: "AI systems",
    line: "LLMs that hold up in production.",
    body: "Document extraction, structured outputs, evaluation harnesses and review workflows: the layer that makes a model reliable enough for the system that depends on it.",
    points: ["Document extraction pipelines", "Structured outputs and validation", "Evaluation and observability"],
    image: "/media/specimens/svc-ai.webp",
    alt: "A steel ball joined by thin rods to smaller balls around it, one of them red.",
  },
];

export type Plan = { key: string; name: string; price: string; unit: string; line: string; includes: string[]; cta: string };

export const PLANS: Plan[] = [
  {
    key: "landing-page",
    name: "Landing page",
    price: "$750",
    unit: "one-time",
    line: "One page, designed and built from scratch around what you sell.",
    includes: ["Custom design, no templates", "Built, launched and handed over", "Fully customisable afterwards"],
    cta: "Start a landing page",
  },
  {
    key: "care-plan",
    name: "Care plan",
    price: "$299",
    unit: "per month",
    line: "I keep the site running and the leads looked after, so you don’t have to.",
    includes: ["Maintenance and upkeep", "Leads captured and followed up", "A custom admin panel, shaped around how you work"],
    cta: "Start a care plan",
  },
];

export const CUSTOM = {
  name: "Everything else",
  price: "Quoted",
  unit: "per project",
  line: "Software, SaaS products, AI systems and consultancy are scoped first and quoted on what they need.",
  cta: "Ask for a quote",
};
