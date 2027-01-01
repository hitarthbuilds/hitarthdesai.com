import { PROFILE } from "@/content/profile";

/*
  What search engines and answer engines are told about the site, in one place.
  Every figure and claim here is also written on a page a person can read: nothing is said only to machines.
*/
export const SITE = PROFILE.url;
export const abs = (path = "/") => `${SITE}${path === "/" ? "" : path}`;

/* One id per thing, so every page's data points at the same person and the same practice. */
export const ID = { person: `${SITE}/#person`, site: `${SITE}/#website`, practice: `${SITE}/#practice` };

export const PERSON = {
  "@type": "Person",
  "@id": ID.person,
  name: PROFILE.name,
  alternateName: ["hitarthbuilds", "Hitarth"],
  url: SITE,
  image: abs("/assets/me/portrait.webp"),
  jobTitle: PROFILE.title,
  description: "Hitarth Desai is an AI systems engineer in Surat, India. He designs and builds websites, software, SaaS products and AI systems for clients, and writes field notes on putting language models into production.",
  worksFor: { "@type": "Organization", name: "InfraDock AI" },
  alumniOf: { "@type": "CollegeOrUniversity", name: "Gujarat Technological University" },
  address: { "@type": "PostalAddress", addressLocality: PROFILE.location.city, addressRegion: PROFILE.location.region, addressCountry: PROFILE.location.countryCode },
  sameAs: PROFILE.sameAs,
  knowsAbout: [
    "AI systems engineering",
    "LLM structured outputs",
    "Document extraction pipelines",
    "Evaluation harnesses",
    "Data infrastructure",
    "Web development",
    "Next.js",
    "SaaS product engineering",
    "E-commerce storefronts",
  ],
};

export const WEBSITE = {
  "@type": "WebSite",
  "@id": ID.site,
  url: SITE,
  name: PROFILE.name,
  description: "Websites, software, SaaS products and AI systems, designed and built by Hitarth Desai.",
  inLanguage: "en",
  publisher: { "@id": ID.person },
};

/* The practice: what can be hired and from where. Based in India, working remotely with clients anywhere. */
export const PRACTICE = {
  "@type": "ProfessionalService",
  "@id": ID.practice,
  name: `${PROFILE.name} · Websites, software and AI systems`,
  url: SITE,
  image: abs("/assets/me/portrait.webp"),
  founder: { "@id": ID.person },
  address: { "@type": "PostalAddress", addressLocality: PROFILE.location.city, addressRegion: PROFILE.location.region, addressCountry: PROFILE.location.countryCode },
  areaServed: "Worldwide",
  priceRange: "$750+",
  serviceType: ["Web design and development", "Custom software development", "SaaS product development", "AI systems engineering", "Technical consultancy"],
  sameAs: PROFILE.sameAs,
};

/* The two prices that are fixed, as offers. The figures are the ones printed on the Pricing page (lib/site.ts). */
export const OFFERS = {
  "@type": "OfferCatalog",
  name: "Fixed prices",
  itemListElement: [
    {
      "@type": "Offer",
      name: "Landing page",
      description: "One page, designed and built from scratch around what you sell. Custom design, built, launched and handed over.",
      price: "750",
      priceCurrency: "USD",
      url: abs("/pricing"),
      itemOffered: { "@type": "Service", name: "Landing page design and build", provider: { "@id": ID.practice } },
    },
    {
      "@type": "Offer",
      name: "Care plan",
      description: "Maintenance and upkeep, leads captured and followed up, and a custom admin panel. Billed monthly.",
      priceSpecification: { "@type": "UnitPriceSpecification", price: "299", priceCurrency: "USD", unitCode: "MON", billingIncrement: 1 },
      url: abs("/pricing"),
      itemOffered: { "@type": "Service", name: "Website care plan", provider: { "@id": ID.practice } },
    },
  ],
};

export const graph = (...nodes: object[]) => ({ "@context": "https://schema.org", "@graph": nodes });

export const crumbs = (...trail: [name: string, path?: string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: trail.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, ...(path ? { item: abs(path) } : {}) })),
});

export const webPage = (path: string, name: string, description: string, type = "WebPage") => ({
  "@type": type,
  "@id": `${abs(path)}#page`,
  url: abs(path),
  name,
  description,
  inLanguage: "en",
  isPartOf: { "@id": ID.site },
  about: { "@id": ID.person },
});

/* Questions and answers, as a page shows them and as a machine reads them. */
export type Qa = { q: string; a: string };
export const faqPage = (path: string, list: Qa[]) => ({
  "@type": "FAQPage",
  "@id": `${abs(path)}#faq`,
  mainEntity: list.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
});
