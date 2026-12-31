import { Voices } from "@/components/Voices";
import { voices, type Voice } from "@/lib/testimonials";

const who = (v: Voice) => (v.empty ? `Their role, ${v.client}` : [v.role, v.client].filter(Boolean).join(", "));
const size = (v: Voice) => (v.empty || v.quote.length <= 120 ? "s" : v.quote.length <= 260 ? "m" : "l");

/**
 * The testimonials as a section of a page. Draws nothing at all until one is published in the
 * admin panel, except on a developer's machine, where outlines stand in and are flagged as such.
 */
export async function VoicesSection({ id = "voices", tone = "light" }: { id?: string; tone?: "light" | "dark" | "night" | "hi" }) {
  const items = await voices();
  if (!items.length) return null;
  return (
    <section className="sec sheet vo-sec" id={id} data-tone={tone} aria-labelledby={`${id}-title`}>
      <header className="sec-head">
        <p className="mono kick">
          <b>Clients</b>
          <span>In their own words</span>
        </p>
        <h2 className="sec-title dx" id={`${id}-title`} data-reveal="up">
          What clients <span className="mk">say<i className="dot">.</i></span>
        </h2>
      </header>
      {items[0].empty && (
        <p className="mono vo-flag">
          <b>Preview on this machine only.</b> Nothing is published yet, so the live site leaves this section out. Add testimonials in the admin panel, under Testimonials.
        </p>
      )}
      <Voices items={items} />
    </section>
  );
}

/** One client's words on their own: the client's case study when `slug` is given, otherwise the first one. */
export async function VoiceQuote({ slug, className = "" }: { slug?: string; className?: string }) {
  const all = await voices();
  const v = slug ? all.find((x) => x.slug === slug) : all[0];
  if (!v) return null;
  return (
    <figure className={`vq ${className}`.trim()} data-empty={v.empty ? "" : undefined} data-len={size(v)}>
      <blockquote className="serif">{v.empty ? <p>{`${v.client}’s words go here.`}</p> : v.quote.split(/\n{2,}/).map((para, k) => <p key={k}>{para}</p>)}</blockquote>
      <figcaption>
        <b>{v.empty ? "Their name" : v.name}</b>
        <span>{who(v)}</span>
        {v.empty && <em className="mono">Not published yet · left off the live site</em>}
      </figcaption>
    </figure>
  );
}
