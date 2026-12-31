# hitarthdesai.com

Portfolio of Hitarth Desai, AI Systems Engineer. A small Next.js app: static pages and plain CSS. Lenis provides smooth scrolling; everything else is React and CSS.

```sh
npm install
npm run dev        # http://localhost:3000
npm run build      # every route is prerendered
```

## Where to edit

| Change | File |
| --- | --- |
| Case studies (copy, tools, links, images) | `src/content/projects.ts` |
| Which projects are live sites, and their URLs | `LIVE` in `src/content/live.ts`. The Work page (its rail and its index), the home reel and the previous and next links on case studies list only these; a case study that is not in `LIVE` keeps its page at `/projects/<slug>` but is not listed anywhere |
| Services and the two fixed-price plans | `src/content/services.ts` |
| Name, social links, structured data | `src/content/profile.ts` |
| Field notes featured on the home page and at the top of `/blog` | `src/content/notes.ts` |
| Topics the notes on `/blog` can be filtered by (each is a list of post tags) | `NOTE_TOPICS` in `src/content/notes.ts` |
| Blog posts | `content/blog/*.md` (front matter: title, description, excerpt, date, tags) |
| Pages | `src/app/` (`/`, `/services`, `/work`, `/pricing`, `/about`, `/contact`, `/blog`, `/projects/[slug]`) |
| Loader, header and menu, page curtains, footer, home sections | `src/components/` (`Intro`, `Mast`, `Transit`, `Footer`, `home/`). The home page opens with two full-screen chapters, `home/Hero` (paper) and `home/Creed` (ink); the header takes the colours of the section under it |
| Search and filters on `/blog`, the contents list on a post | `src/components/` (`NoteBrowser`, `TocSpy`) |
| The ring that trails the pointer, the depth on the two home chapters, the line of type before the creed, the stack list | `src/components/` (`Cursor`, `home/Depth`); the line's phrases are `TICK` in `src/app/page.tsx`, and the stack is counted from the `tools` of each case study |
| The four steps from brief to live, and the red section that asks for the project | `src/components/` (`Process`: home and services; `Pitch`: home and work, counted from `LIVE`) |
| Client testimonials | Posted from the admin panel at `/admin/testimonials` (add, edit, publish or hide, reorder, delete) and kept in the `testimonials` table. `src/lib/testimonials.ts` reads the published ones through Next's data cache; saving in the panel expires it, so the site changes at once. Drawn by `VoicesSection` (home, work) and `VoiceQuote` (the linked case study, the contact page). With none published the site leaves those sections out; on a developer's machine outlines stand in |
| The pieces that fill in the contact form | `src/components/`: `BriefBuilder` (contact: tap what you need, the words land in the form), `PlanDial` (plans), `NotePicker` (field notes). `PlanDial` links to `/contact?from=brief:<keys>;m=<months>`, which `BriefBuilder` reads to pre-pick; its options are `BRIEF` in `src/app/contact/page.tsx` |
| Palette, type and section styles | `src/styles/` (`base.css` holds the tokens, `shell.css` the header, menu, curtains, footer and the sections shared between pages, `top.css` the home chapters, `motion.css` the shared reveals and the pointer ring) |
| Admin panel | `src/app/admin/` and `src/styles/admin.css`; see Admin below |
| Images | `public/media/`; live-site captures (2000 × 1250) in `public/work/live/` |

## Pictures

Three kinds, each used for one thing:

- **Live-site captures** (`public/work/live/`) for the six projects that are live sites.
- **Photographs** (`public/media/portraits/`, `public/media/field/`, `public/media/hero-stair.webp`) for people, the guitar and the bar. They stay black and white. The one exception is the portrait that opens the home page (`public/media/hero-suit.webp`): it is not a photograph but a picture generated with vidIQ from two of them, kept in colour and white-balanced so its wall matches the page.
- **Rendered covers** for everything that has no photograph: every field note (`public/media/notes/<slug>.webp`, plus a 720px `<slug>-s.webp`), the four projects without a live site and the six services (`public/media/specimens/`). They are objects in steel, black and one band of red lacquer, ray-marched in a fragment shader; the scenes, the renderer and how to add a cover for a new note are in `tools/covers/`. Alt text for each lives in `src/content/covers.ts`. A note published before its cover exists borrows another note's.

The visual system (ivory paper and ink grounds, one red, Archivo set heavy and narrow in capitals for display, Newsreader for quoted lines, Geist for text and small tracked labels, square corners throughout) is defined in `src/styles/base.css`. The share images (`src/lib/og.tsx`) are still drawn with the Open Sans files in `src/fonts/`, which also holds their licence.

Motion respects `prefers-reduced-motion`: the loader, smooth scrolling, the pinned sections, the page curtains and the scroll reveals all stand down, and the content stays readable without JavaScript.

## Admin

`/admin` is the outreach engine's panel. Its environment variables are listed in `.env.example`.

- **Sign-in is by passkey only**, and the panel holds at most two. While none exists, `/admin/login` asks for `ADMIN_PASSWORD` once, as a setup code, to create the first; the second is added from Settings. The last passkey cannot be removed from the panel. If both are lost, delete the rows of the `passkeys` table in Neon and the setup code works again. A session belongs to the passkey that opened it and lasts 14 days: removing a passkey signs out every browser that came in with it, and a cookie that names no passkey (one left from the old password sign-in) is refused. Passkeys are tied to `hitarthdesai.com`, so they do not work on a `*.vercel.app` preview address.
- **Next** (`/admin`) ranks what to do by what it is expected to bring in. The model is in `src/lib/advisor/`: it learns reply and payment rates from the panel's own data, and until there is enough of it leans on the starting guesses in `START` (`src/lib/advisor/model.ts`), which are assumptions to replace with real numbers.
- A form sent after the session has ended is not saved: the panel shows `src/app/admin/(panel)/error.tsx`, which says so and offers a reload that leads back to sign-in.
- **Income** records payments and shows the month against the monthly goal (set in Settings; ₹10,00,000 by default) and how much of it is on retainer.
- **Analytics** (`/admin/analytics`) has four views. *Visitors* reads Google Analytics (`src/lib/ga4.ts`): who came, and under it which sources and first pages stayed and sent an enquiry (`getDeeper`); if that second report fails, the first still shows. *Outreach* and *Money* are counted from the panel's own tables (`src/lib/insights.ts`): where job posts drop out between found and paid, who answers by kind of job, fit score, address and day, which button on the site an enquiry began from, income by month split into projects and retainers, and the pace towards the goal. Reply rates only count companies that have had 14 days to answer. *Model* replays the reply model against the companies already emailed, rating each from earlier outcomes only (`backtest` and `verdict` in `src/lib/advisor/model.ts`), and says whether its top third out-answers the rest by more than luck; it needs 60 emailed companies and 8 replies before it will say anything.
- Testimonials, companies, emails and settings each have their own page; the panel shares the site's type and colours (`src/styles/admin.css`, ink by default with a paper look behind the theme button).
