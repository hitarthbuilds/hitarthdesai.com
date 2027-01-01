/*
  Everything the site says lives here. Edit this file to change copy, links and prices.
  Sources: hitarthdesai.com (profile, services, plans, case studies, testimonials) and the live client sites.
*/

export type Preset = { base: string; addons: string[]; langs?: number; pages?: number };
export type Testimonial = { text: string; name: string; role: string };

export type World = {
  id: string;
  letter: string;
  name: string;
  short?: string;
  host: string;
  url: string;
  field: string;
  type: string;
  concept?: boolean;
  line: string;
  points: string[];
  stack: string[];
  shots: string[];
  quote?: Testimonial;
  preset: Preset;
  /* The client's own palette, sampled from their site. */
  bg: string;
  ink: string;
  acc: string;
  accInk: string;
  /* The colour its letter takes in the wordmark, on black. */
  mark: string;
  /* Two colours the hero shader drifts towards while the letter is hovered. */
  glow: [string, string];
};

export type Extra = {
  id: string;
  name: string;
  client: string;
  host: string;
  url: string;
  field: string;
  type: string;
  line: string;
  notes: { title: string; text: string }[];
  stack: string[];
  image: string;
  alt: string;
  quote?: Testimonial;
  preset: Preset;
  links: { label: string; href: string }[];
};

export const person = {
  name: "Hitarth Desai",
  title: "AI systems engineer",
  city: "Surat, India",
  coords: "21.17° N, 72.83° E",
  contact: "/contact",
  resume: "/Hitarth-Desai-Resume.pdf",
  blog: "/blog",
  work: "/work",
  linkedin: "https://www.linkedin.com/in/hitarth-desai10/",
  links: [
    { label: "LinkedIn", href: "https://www.linkedin.com/in/hitarth-desai10/" },
    { label: "GitHub", href: "https://github.com/hitarthbuilds" },
    { label: "X", href: "https://x.com/hitarthbuilds" },
    { label: "Hugging Face", href: "https://huggingface.co/hitarthbuilds" },
    { label: "PyPI", href: "https://pypi.org/user/hitarth_builds_10/" },
  ],
};

export const services = ["Websites", "Software", "SaaS products", "AI systems", "Consultancy"];

/* The seven worlds, in the order they spell HITARTH. `preset` is what the quote builder loads for "price one like it". */
export const worlds: World[] = [
  {
    id: "shott", letter: "H", name: "SHOTT", host: "shott.in", url: "https://shott.in/",
    field: "Venue operations", type: "Booking platform",
    line: "A booking platform that connects timed reservations with server-validated quotes and entry checks at the venue.",
    points: [
      "Five venues across Mumbai, Pune and Hyderabad, each with its own games, deals and hours",
      "The server checks the venue, the slot and the quote before a booking exists",
      "Every booking issues a signed QR ticket, and staff check guests in at their own venue",
      "Reports for bookings, guest counts and capacity by date",
    ],
    stack: ["Next.js", "TypeScript", "SQLite", "Motion"],
    shots: ["Homepage", "Choose your game", "Tickets and parties", "Guest reviews"],
    quote: {
      text: "Working with Hitarth was a genuinely smooth experience. He understood what we wanted to achieve and translated that into a website that feels modern, polished, and aligned with our brand. His attention to detail and ability to execute made the entire process seamless.",
      name: "Smeet Shah", role: "Founder, Shott",
    },
    preset: { base: "platform", addons: ["pay", "accounts", "booking", "analytics", "cms"] },
    bg: "#0a0e27", ink: "#ffffff", acc: "#fdcc0d", accInk: "#0a0e27", mark: "#fdcc0d", glow: ["#5b2fd6", "#fdcc0d"],
  },
  {
    id: "grassroot", letter: "I", name: "Grassroot", host: "grassroot-design-studio.vercel.app", url: "https://grassroot-design-studio.vercel.app/",
    field: "Architecture studio", type: "One-page site",
    line: "One continuous drawing. An ink house turns to stone, gets cut open into a section, and you walk through its rooms.",
    points: [
      "The hero is a live drawing: move across the ink and the house shows up in stone",
      "Scrolling cuts the building open, then walks the hall, the stair and the opening in the roof",
      "Five house forms, modelled for the site",
      "It ends on one ask: send a photo of your plot",
    ],
    stack: ["Canvas", "JavaScript"],
    shots: ["The drawing", "The section", "The hall", "The stair"],
    preset: { base: "landing", addons: ["scene", "story"] },
    bg: "#f6ebd7", ink: "#1d1914", acc: "#1d1914", accInk: "#f6ebd7", mark: "#f6ebd7", glow: ["#8a7a5c", "#f6ebd7"],
  },
  {
    id: "fossae", letter: "T", name: "Fossae", host: "fossae.in", url: "https://fossae.in/",
    field: "Fashion commerce", type: "Storefront",
    line: "A fashion storefront with merchant tools for product variants, inventory, orders and consent-gated analytics.",
    points: [
      "Collection 01, Ebony & Ivory: eight pieces behind a WebGL opening",
      "Variants, bag and customer accounts, with orders a customer can come back to",
      "Razorpay payment events and Shiprocket fulfilment wired into stock and order tools",
      "First-party reports from campaign to checkout, with GA4 only after consent",
    ],
    stack: ["Node.js", "Express", "Liquid", "PostgreSQL", "GA4"],
    shots: ["Ebony & Ivory", "Vesper", "Monument", "All eight pieces"],
    quote: {
      text: "Hitarth brought a great combination of technical understanding and design sensibility to the project. He was proactive, easy to communicate with, and clearly invested in getting things right.",
      name: "Unnati", role: "Founder, Fossae",
    },
    preset: { base: "store", addons: ["scene", "accounts", "ops", "analytics"] },
    bg: "#16110d", ink: "#f3f0e9", acc: "#f3f0e9", accInk: "#16110d", mark: "#e9dcc6", glow: ["#a0643a", "#e9dcc6"],
  },
  {
    id: "pooja", letter: "A", name: "Pooja Naik", host: "pooja-naik.vercel.app", url: "https://pooja-naik.vercel.app/",
    field: "Emcee and presenter", type: "One-page concept", concept: true,
    line: "One voice, three languages, any size of room. A fader takes her from boardroom to stadium and the whole page changes with it.",
    points: [
      "English, Hindi and Gujarati, switched from the nav",
      "A room-size fader: five rooms, five palettes, five crowds",
      "A camera you operate. Ten frames, and you take the shot",
      "The booking form writes her a cue card and opens Instagram",
    ],
    stack: ["Canvas", "JavaScript"],
    shots: ["The name", "Boardroom", "Stadium", "Midnight black"],
    preset: { base: "landing", addons: ["scene", "story"], langs: 2 },
    bg: "#c40c2e", ink: "#ffffff", acc: "#ffb8ca", accInk: "#3a0410", mark: "#f0163f", glow: ["#c40c2e", "#ffb8ca"],
  },
  {
    id: "barenature", letter: "R", name: "BareNature", host: "barenature.co.in", url: "https://barenature.co.in/",
    field: "Storefront operations", type: "Storefront",
    line: "An ecommerce storefront with product variants, inventory workflows, PDF invoices and corporate gifting enquiries.",
    points: [
      "Two brands from one kitchen, seven flavours, six ingredient stories",
      "Checkout runs against prices the server calculates",
      "Corporate gifting buyers get their own quote path",
      "Staff manage stock, orders and customers, and download GST invoices as PDFs",
    ],
    stack: ["React", "Vite", "Node.js", "PostgreSQL", "PDF-lib"],
    shots: ["Homepage", "The philosophy", "Seven flavours", "Six ingredients"],
    quote: {
      text: "Hitarth did an excellent job bringing our brand online. The website feels clean, intuitive, and thoughtfully designed. What stood out was his ability to understand the brand's identity and translate it into a digital experience without overcomplicating things.",
      name: "Founder", role: "BareNature",
    },
    preset: { base: "store", addons: ["story", "accounts", "ops", "analytics"] },
    bg: "#efe6d5", ink: "#231a12", acc: "#231a12", accInk: "#efe6d5", mark: "#dba63f", glow: ["#7a5a1e", "#dba63f"],
  },
  {
    id: "arytrains", letter: "T", name: "Arytrains", host: "arytrains.vercel.app", url: "https://arytrains.vercel.app/",
    field: "Fitness coaching", type: "One-page site with a coach login",
    line: "1:1 body recomposition coaching built on ghar ka khana. Chrome type, a thali that fills itself, and an application that takes two minutes.",
    points: [
      "A strict diet gets struck out line by line, then a plate builds itself: dal, roti, chawal, sabzi, dahi",
      "Train, fuel, track, adjust. Four steps, each with its own moving diagram",
      "Reels pulled in from Instagram",
      "An application form for clients and a login for the coach",
    ],
    stack: ["Next.js", "TypeScript"],
    shots: ["Built on evidence", "Ghar ka khana", "Train", "Adjust"],
    preset: { base: "landing", addons: ["story", "accounts"] },
    bg: "#050505", ink: "#f4f4f5", acc: "#dcdce0", accInk: "#050505", mark: "#d9d9de", glow: ["#6c6d78", "#f1f1f3"],
  },
  {
    id: "shahbv", letter: "H", name: "Shah Business Ventures", short: "Shah BV", host: "shahbv.vercel.app", url: "https://shahbv.vercel.app/",
    field: "Interactive property catalogue", type: "Company site",
    line: "A corporate and real estate website with a browsable property footprint, detailed listings and responsive WebGL motion.",
    points: [
      "A family office from Surat, since 1981. Six businesses on one site",
      "A property footprint you can browse, with listings that open in context",
      "Three.js scenes and transitions carry you from one page to the next",
      "Motion adapts to the device and to reduced-motion settings",
    ],
    stack: ["React", "TypeScript", "Vite", "Three.js", "Framer Motion"],
    shots: ["Homepage", "Three decades", "30+ years", "Group value"],
    quote: {
      text: "Hitarth understood our requirements quickly and delivered a website that exceeded our expectations. His ability to balance aesthetics with usability really stood out. Would definitely recommend working with him.",
      name: "Rishi Shah", role: "Director, Shah Business Ventures",
    },
    preset: { base: "site", addons: ["scene", "story"], pages: 6 },
    bg: "#f3f2ee", ink: "#0e0e0e", acc: "#0e0e0e", accInk: "#f3f2ee", mark: "#f3f2ee", glow: ["#2443e6", "#f3f2ee"],
  },
];

/* Two more client builds. The name ran out of letters. */
export const extras: Extra[] = [
  {
    id: "seerflow", name: "SeerFlow", client: "Tetheric Systems", host: "seerflow.in", url: "https://seerflow.in/",
    field: "Cash-flow intelligence", type: "SaaS product",
    line: "A treasury workspace for D2C brands. The backend computes cash positions and reconciles payouts. AI explains what moved.",
    notes: [
      { title: "Calculate the figures", text: "Operators need to know which payouts, costs and expected receipts make up a cash position. Those calculations stay in backend services." },
      { title: "Ground the explanation", text: "The model explains the figures those services return. A numeric guardrail rejects any amount that does not appear in the underlying data." },
    ],
    stack: ["SaaS", "Backend services", "LLM explanations", "Numeric guardrails"],
    image: "/assets/systems/seerflow.jpg",
    alt: "The SeerFlow homepage: “Know your true profit, not just sales,” beside a diagram linking Shopify, Cashfree, Meta Ads, Shiprocket, Google Ads and Razorpay.",
    quote: {
      text: "Beyond the technical execution, he understands the product at an architectural level and has the ability to turn complex ideas into intuitive digital experiences.",
      name: "Ravi", role: "CEO, Tetheric Systems Private Limited",
    },
    preset: { base: "saas", addons: ["analytics", "aifeature"] },
    links: [
      { label: "Visit seerflow.in", href: "https://seerflow.in/" },
      { label: "The architecture note", href: "/blog/ai-explains-backend-computes-seerflow" },
    ],
  },
  {
    id: "reaxon", name: "Reaxon Innovations", client: "Reaxon Innovations", host: "reaxon.in", url: "https://reaxon.in/",
    field: "Pharmaceutical catalogue", type: "Company site",
    line: "A pharmaceutical catalogue with structured product pages, business enquiries and a careers intake workflow.",
    notes: [
      { title: "Enquiries keep their context", text: "Each product leads into an enquiry that carries the product with it, so nobody has to ask which one." },
      { title: "A desk for the team", text: "Staff review enquiries and job applications by status." },
    ],
    stack: ["React", "TypeScript", "Vercel Functions", "Turso", "GSAP"],
    image: "/assets/work/reaxon-1.jpg",
    alt: "The Reaxon Innovations homepage: “Reimagining Chemistry” over laboratory glassware.",
    preset: { base: "site", addons: ["cms"], pages: 2 },
    links: [
      { label: "Visit reaxon.in", href: "https://reaxon.in/" },
      { label: "Every client build", href: "/work" },
    ],
  },
];

/* Open-source AI tooling, from the case studies on hitarthdesai.com. */
export const systems = [
  {
    id: "confident-extract", name: "confident-extract", field: "Structured extraction",
    line: "An open-source Python library that turns model responses into schema-validated records using msgspec.",
    tools: ["Python", "msgspec", "Schema validation"],
    href: "https://pypi.org/project/confident-extract/", cta: "PyPI",
  },
  {
    id: "promptcrucible", name: "promptcrucible", field: "Prompt evaluation",
    line: "A multi-agent workbench for running prompt variants against evaluation harnesses and comparing their results.",
    tools: ["Multi-agent systems", "Evaluation harnesses", "LLM evaluation"],
    href: "https://github.com/hitarthbuilds/prompt-crucible", cta: "GitHub",
  },
  {
    id: "answerrank", name: "AnswerRank AI", field: "Search diagnostics",
    line: "A diagnostic tool that uses Gemini and Firecrawl to score how discoverable a page is to AI answer engines.",
    tools: ["Gemini", "Firecrawl", "Answer-engine optimization"],
    href: "https://github.com/hitarthbuilds/AnswerRank", cta: "GitHub",
  },
  {
    id: "autodataset", name: "AutoDataset Lab", field: "Dataset intelligence",
    line: "An inspection and cleaning workspace for profiling machine-learning datasets and surfacing data-quality problems.",
    tools: ["Dataset profiling", "Data cleaning", "Training data"],
    href: "https://github.com/hitarthbuilds/autodataset", cta: "GitHub",
  },
];

/* The three notes on the front page of /blog. Slugs are file names in content/blog; a slug that no longer exists is skipped. */
export const featuredNotes = [
  "dead-letter-queues-llm-extraction-pipelines",
  "constrained-decoding-vs-post-hoc-validation-llm-extraction",
  "ai-explains-backend-computes-seerflow",
];

/*
  Prices. The landing page ($750) and the care plan ($299 a month) are the two fixed prices from hitarthdesai.com.
  Every other number below is an indicative starting point for the quote builder. Change them here.
*/
export const pricing = {
  inrPerUsd: 88,
  care: { perMonth: 299, months: [0, 3, 6, 12, 24] },
  rushMultiplier: 1.25,
  schedule: [
    { label: "To book the slot", share: 0.4 },
    { label: "At design sign-off", share: 0.3 },
    { label: "At launch", share: 0.3 },
  ],
  bases: [
    { id: "landing", name: "Landing page", price: 750, weeks: 2, fixed: true },
    { id: "site", name: "Company site", price: 2400, weeks: 4 },
    { id: "store", name: "Storefront", price: 4800, weeks: 6 },
    { id: "platform", name: "Booking platform", price: 8500, weeks: 10 },
    { id: "software", name: "Software", price: 3600, weeks: 5 },
    { id: "saas", name: "SaaS product", price: 12000, weeks: 12 },
    { id: "ai", name: "AI system", price: 6500, weeks: 6 },
    { id: "consult", name: "Consultancy", price: 1200, weeks: 1 },
  ] as { id: string; name: string; price: number; weeks: number; fixed?: boolean }[],
  addons: [
    { id: "scene", name: "3D or canvas scene", price: 900, weeks: 1 },
    { id: "story", name: "Scroll-driven storytelling", price: 600, weeks: 0.5 },
    { id: "cms", name: "Admin panel for your content", price: 700, weeks: 1 },
    { id: "pay", name: "Online payments", price: 800, weeks: 1, hideFor: ["store"] },
    { id: "accounts", name: "Accounts and login", price: 900, weeks: 1 },
    { id: "booking", name: "Bookings and QR tickets", price: 1500, weeks: 2 },
    { id: "ops", name: "Order desk: stock, orders, invoices", price: 1800, weeks: 2 },
    { id: "analytics", name: "First-party analytics and funnel reports", price: 700, weeks: 1 },
    { id: "aifeature", name: "An AI feature inside the product", price: 2500, weeks: 2 },
    { id: "copy", name: "Copywriting", price: 400, weeks: 0.5 },
  ] as { id: string; name: string; price: number; weeks: number; hideFor?: string[] }[],
  perLanguage: 250,
  perPage: 250,
};
