# hitarthdesai.com

The site of Hitarth Desai, AI systems engineer and web developer: nine client builds, the AI systems work, field notes, pricing and a contact form that feeds the admin panel. A Next.js app (App Router); every public page is prerendered. GSAP and Lenis drive the motion.

```sh
npm install
npm run dev        # http://localhost:3000
npm run build      # every public route is prerendered
```

## How it is laid out

The app has two root layouts, so the public site and the panel share no styles or scripts:

- `src/app/(site)/` is the public site. Each page has its own stylesheet beside it and its own design; `src/site/` holds its components and data.
- `src/app/(engine)/` is the admin panel and the unsubscribe page. Both are kept out of search (`noindex`, and disallowed in `robots.txt`).

Moving between the two is a full page load. Inside the site, `Shell` draws the header and menu, plays the loader once per tab, and covers each page change with that page's own curtain.

## Where to edit

| Change | File |
| --- | --- |
| The nine builds (copy, colours, links, what each client said as a fallback), the facts about Hitarth | `src/site/lib/cases.ts`, `src/site/lib/site.ts` |
| Pages, their menu colours and the curtain each one arrives with | `src/site/lib/routes.ts` |
| The accent colour (vermilion `#ff4d1f`): the site, the contact page and its door, share cards, the icon, the admin panel | `--acc` in `src/app/(site)/globals.css`, `--hot` in `src/app/(site)/contact/contact.css` and `src/styles/admin.css`, the contact row in `src/site/lib/routes.ts`, `src/lib/og.tsx`, `src/app/icon.svg` |
| A page and its design | `src/app/(site)/<page>/page.tsx` and the `.css` beside it. Home is `(site)/page.tsx` with `home.css`; a case study is `(site)/work/[id]` drawn by `src/site/components/case/CasePage.tsx` |
| Header, menu, loader, curtains, pointer | `src/site/components/` (`Shell`, `Loader`, `Cursor`) and `src/app/(site)/shell.css` |
| The hero about Hitarth and the ring of clients under it | `src/site/components/home/` (`Me`, `Ring`) |
| The two plans and the quote builder | `src/site/lib/pricing.ts`, `src/site/components/Pricing.tsx`. "Send this quote" carries the built quote to the contact form |
| The contact form | `src/site/components/EnquiryForm.tsx` (what the buttons pre-fill) and `src/site/actions/enquiry.ts` (the server action that saves the enquiry as a lead in the panel). A link to `/contact?from=<where>` records where the enquiry began |
| The hire pages (`/hire`, `/hire/<role>`) | `src/site/lib/hire.ts` holds every word; `src/site/components/hire/HireSheet.tsx` and `src/app/(site)/hire/hire.css` draw the sheet. Prices are read from `src/site/lib/site.ts`, never typed in |
| The cost guides (`/cost/<topic>`) | `src/site/lib/cost.ts` (words, and which builds are worked out), `src/site/components/cost/`, `src/app/(site)/cost/cost.css`. Change `COST_UPDATED` when the figures are checked again. `/cost` itself sends visitors to Pricing |
| Blog posts | `content/blog/*.md` (front matter: title, description, excerpt, date, tags). They appear at `/blog` and `/blog/<slug>`; the three on the front page of `/blog` are `featuredNotes` in `src/site/lib/site.ts` |
| Client testimonials | Posted from the panel at `/admin/testimonials` and kept in the `testimonials` table; `src/site/lib/voices.ts` puts them on the home page, the contact page and the client's case study. Without a database (a developer's machine) the quotes in `src/site/lib/site.ts` stand in |
| Name, social links | `src/content/profile.ts` |
| The questions answered on Pricing, About and Systems | `src/site/lib/answers.ts`. The same list is printed on the page and sent to search engines, so they cannot drift apart |
| Admin panel | `src/app/(engine)/admin/` and `src/styles/admin.css`; see Admin below |
| Images | `public/assets/` (captures of the client sites, portraits, the systems page); `public/media/notes/` holds a rendered cover for each post (made with `tools/covers/`, alt text in `src/content/covers.ts`) |

## Search and AI answers

- **Titles, descriptions, canonical addresses**: each page exports its own `metadata`; the pattern is `<page> · Hitarth Desai`, set in `src/app/(site)/layout.tsx`.
- **Structured data**: `src/site/lib/seo.ts` holds one description of the person, the site and the practice, and every page links to them by id (`JsonLd` prints it). Case studies, posts, the plans and the question lists each add their own.
- **`/sitemap.xml`** (`src/app/sitemap.ts`) lists every page, case study and post with its picture. **`/robots.txt`** (`src/app/robots.ts`) allows search engines and the AI crawlers by name, and keeps `/admin`, `/unsubscribe` and `/api/` out.
- **`/llms.txt`** and **`/llms-full.txt`** (`src/site/lib/llms.ts`) give language models the site as plain text: who he is, what he charges, the nine builds, and every post in full.
- **Share images**: every page has an `opengraph-image.tsx` beside it, drawn by `src/lib/og.tsx` in that page's colours with the Open Sans files in `src/fonts/`.
- **Only the real site is indexed.** On any other address (a preview, a developer's machine) `robots.txt` disallows everything, pages carry `noindex`, and Google Tag Manager does not load.
- **Verification**: `public/google946d71d2fb151749.html` is what proves ownership of the `https://hitarthdesai.com/` property in Google Search Console; deleting it drops the verification. Setting `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION` in Vercel prints the two verification tags, and a DNS record works as well and needs neither.
- **New pages**: `npm run indexnow` sends every address in the sitemap to Bing and the other IndexNow search engines. The key it signs with is `public/cecd81ec73bf37b52bba127e8520a183.txt`.
- **Old addresses** redirect for good (`next.config.ts`): `/services` to `/pricing`, `/notes` to `/blog`, `/projects` to `/work`, and each old `/projects/<slug>` to its case study or to `/systems`.

Measurement is Google Tag Manager (`GTM-MZBP685D`, which carries GA4). `src/site/components/Tracking.tsx` names every link and button click by where it sits on the page, and the contact form reports `form_start` and `generate_lead`.

Motion respects `prefers-reduced-motion`: the loader, smooth scrolling, the pinned sections and the curtains all stand down, and every page reads in full without JavaScript.

## Admin

`/admin` is the outreach engine's panel. Its environment variables are listed in `.env.example`.

- **Sign-in is by passkey only**, and the panel holds at most two. While none exists, `/admin/login` asks for `ADMIN_PASSWORD` once, as a setup code, to create the first; the second is added from Settings. The last passkey cannot be removed from the panel. If both are lost, delete the rows of the `passkeys` table in Neon and the setup code works again. A session belongs to the passkey that opened it and lasts 14 days: removing a passkey signs out every browser that came in with it, and a cookie that names no passkey (one left from the old password sign-in) is refused. Passkeys are tied to `hitarthdesai.com`, so they do not work on a `*.vercel.app` preview address.
- **Next** (`/admin`) ranks what to do by what it is expected to bring in. The model is in `src/lib/advisor/`: it learns reply and payment rates from the panel's own data, and until there is enough of it leans on the starting guesses in `START` (`src/lib/advisor/model.ts`), which are assumptions to replace with real numbers.
- A form sent after the session has ended is not saved: the panel shows `src/app/(engine)/admin/(panel)/error.tsx`, which says so and offers a reload that leads back to sign-in.
- **Income** records payments and shows the month against the monthly goal (set in Settings; ₹10,00,000 by default) and how much of it is on retainer.
- **Analytics** (`/admin/analytics`) has five views. *Visitors* reads Google Analytics (`src/lib/ga4.ts`): who came, and under it which sources and first pages stayed and sent an enquiry (`getDeeper`); if that second report fails, the first still shows. *Search* reads Google Search Console (`src/lib/gsc.ts`) with the same service account, which must also be a user of the site's Search Console property (Restricted is enough; the panel looks for the domain property, then the address property, and `GSC_SITE_URL` names another): clicks, impressions, click-through rate and position for the 28 days that ended three days ago against the 28 before, searches for your name against all others, outside India against India, the searches and pages worth working on ranked by the clicks a fix could add, and which sitemaps Google has read. Each of its reports loads on its own, so one failing leaves the rest, and a refusal from Google is answered with the steps that fix it. *Outreach* and *Money* are counted from the panel's own tables (`src/lib/insights.ts`): where job posts drop out between found and paid, who answers by kind of job, fit score, address and day, which button on the site an enquiry began from, income by month split into projects and retainers, and the pace towards the goal. Reply rates only count companies that have had 14 days to answer, and so does the model: a reply on day 3 is counted on day 14, with everyone else emailed that day. *Model* replays the reply model against the companies already emailed, a batch at a time, rating each batch only from the companies emailed before it (`backtest` and `verdict` in `src/lib/advisor/model.ts`), and says whether the third it rates highest in each batch out-answers the rest by more than luck; it needs 60 companies emailed 14 or more days ago and 8 replies among them before it will say anything, and at that size it will often miss a real pattern.
- **Testimonials** are filed under one of the builds on the site (`TESTIMONIAL_PROJECTS` in `src/lib/testimonials.ts`). The site draws each one in its client's colours, on the home page and on that client's page, so one filed under no build is kept in the panel and not shown.
- Companies, emails and settings each have their own page. The panel is drawn in the site's black, bone and vermilion with its three typefaces (Unbounded, Hanken Grotesk, JetBrains Mono); all of it is `src/styles/admin.css`, black by default with a bone look behind the theme button.
