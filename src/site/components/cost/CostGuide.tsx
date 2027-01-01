import { PriceIt } from "@/site/components/case/bits";
import { Door, Foot } from "@/site/components/Door";
import Faq from "@/site/components/Faq";
import { Whole } from "@/site/components/ui";
import { COST_UPDATED, costFrom, costs, worked, type Cost } from "@/site/lib/cost";
import { hireBySlug } from "@/site/lib/hire";
import { day } from "@/site/lib/notes";
import { money } from "@/site/lib/pricing";
import Lcd from "./Lcd";
import RunCost from "./RunCost";

const two = (n: number) => String(n).padStart(2, "0");
/* The widest the display gets (cost.css, --cells). Narrower screens show fewer cells and the spare ones run off the left. */
const LCD_CELLS = 15;

/* One question about money, answered the way a calculator would: the figure first, then every key that changes it. */
export default function CostGuide({ c, notes }: { c: Cost; notes: { slug: string; title: string }[] }) {
  const no = costs.indexOf(c) + 1;
  const from = costFrom(c);
  const hire = hireBySlug(c.hire);
  const others = costs.filter((x) => x.slug !== c.slug);
  const sums = c.examples.map((e) => ({ ...e, ...worked(e.id) }));
  const fixed = c.lcd.over.startsWith("Fixed");

  return (
    <main className="pg pg--cost" id="main">
      <header className="co-hero">
        <p className="co-strip mono">
          <span>
            Cost guide {two(no)} / {two(costs.length)}
          </span>
          <span>Hitarth Desai’s prices, in US dollars</span>
          <span>
            Checked <time dateTime={COST_UPDATED}>{day(COST_UPDATED)}</time>
          </span>
        </p>
        <h1 className="co-title">
          <Whole text={c.h1} />
        </h1>
        <div className="co-lcd">
          <p className="co-lcd__over mono">
            <span>{c.lcd.over}</span>
            <span>USD</span>
          </p>
          <p className="co-lcd__num">
            <span className="co-lcd__ghost" aria-hidden="true">
              {"8".repeat(Math.max(0, LCD_CELLS - money(c.lcd.usd).length))}
            </span>
            <Lcd usd={c.lcd.usd} />
          </p>
          <p className="co-lcd__under">
            {fixed ? "" : "from about "}
            {money(c.lcd.usd)} {c.lcd.under}
          </p>
        </div>
        <div className="co-hero__row">
          <p className="co-answer">{c.answer}</p>
          <div>
            <p className="co-intro">{c.intro}</p>
            <p className="co-actions">
              <PriceIt preset={c.preset} like={null} className="btn btn--solid">
                Build your own quote
              </PriceIt>
              <a className="btn" href={`/contact?from=${from}`} data-cursor="Opens the form">
                Get a fixed price <span className="arr">→</span>
              </a>
            </p>
          </div>
        </div>
      </header>

      <section className="co-sec" id="lines" aria-labelledby="lines-t">
        <header className="co-head">
          <p className="mono" data-reveal="">
            <b>01</b> The short answer
          </p>
          <h2 id="lines-t" data-reveal="">
            Line by line.
          </h2>
        </header>
        <table className="co-table">
          <thead>
            <tr className="mono">
              <th scope="col">What you get</th>
              <th scope="col">Price</th>
            </tr>
          </thead>
          <tbody>
            {c.rows.map((r) => (
              <tr key={r.what} data-reveal="">
                <th scope="row">
                  {r.what}
                  <small className="mono">{r.time}</small>
                </th>
                <td>
                  <b>{r.price}</b>
                  <small className={`mono co-flag${r.fixed ? " co-flag--fixed" : ""}`}>{r.fixed ? "Fixed" : "Indicative, from"}</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="co-note" data-reveal="">
          Only the landing page and the care plan are fixed prices. Every other figure is where a quote starts: you get a written scope and a fixed price before any work starts. Taxes are not
          included.
        </p>
      </section>

      <section className="co-sec" id="keys" aria-labelledby="keys-t">
        <header className="co-head">
          <p className="mono" data-reveal="">
            <b>02</b> The keys
          </p>
          <h2 id="keys-t" data-reveal="">
            What moves the price.
          </h2>
        </header>
        <ul className="co-keys" data-n={c.drivers.length}>
          {c.drivers.map((d) => (
            <li key={d.name} data-reveal="">
              <div className="co-key" data-op={d.op}>
                <span className="co-key__op" aria-hidden="true">
                  {d.op}
                </span>
                {d.amount ? <span className="co-key__amt mono">{d.amount}</span> : null}
                <h3>{d.name}</h3>
                <p>{d.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="co-sec" id="worked" aria-labelledby="worked-t">
        <header className="co-head">
          <p className="mono" data-reveal="">
            <b>03</b> Memory recall
          </p>
          <h2 id="worked-t" data-reveal="">
            Worked out on {sums.length === 1 ? "a real build" : "real builds"}.
          </h2>
        </header>
        <div className="co-worked" data-n={sums.length}>
          {sums.map((s, i) => (
            <article className="co-sum" key={s.id} data-reveal="">
              <header className="co-sum__head">
                <img src={s.c.cover} alt={s.c.alt} width={1440} height={900} loading="lazy" decoding="async" />
                <p>
                  <span className="mono">
                    M{i + 1} · {s.c.type}
                    {s.c.concept && !/concept/i.test(s.c.type) ? " · concept" : ""}
                  </span>
                  <b>A build like {s.c.name}</b>
                </p>
              </header>
              <p className="co-sum__text">{s.text}</p>
              <dl>
                {s.lines.map((l, k) => (
                  <div key={l.label}>
                    <dt>
                      <i aria-hidden="true">{k ? "+" : " "}</i>
                      {l.label}
                    </dt>
                    <dd>{money(l.usd)}</dd>
                  </div>
                ))}
              </dl>
              <p className="co-sum__total">
                <span className="mono">= today, indicative · about {s.weeks} weeks</span>
                <b>{money(s.total)}</b>
              </p>
              <p className="co-sum__links mono">
                <a href={s.c.href}>Open the {s.c.short} case →</a>
                <PriceIt preset={s.c.preset} like={s.c.name} className="co-link">
                  Change the keys
                </PriceIt>
              </p>
            </article>
          ))}
        </div>
      </section>

      {c.running ? (
        <section className="co-sec" id="running" aria-labelledby="running-t">
          <header className="co-head">
            <p className="mono" data-reveal="">
              <b>04</b> The other bill
            </p>
            <h2 id="running-t" data-reveal="">
              What it costs to run.
            </h2>
          </header>
          <RunCost from={from} />
        </section>
      ) : null}

      <section className="co-sec" id="less" aria-labelledby="less-t">
        <header className="co-head">
          <p className="mono" data-reveal="">
            <b>{c.running ? "05" : "04"}</b> The minus key
          </p>
          <h2 id="less-t" data-reveal="">
            Ways to spend less.
          </h2>
        </header>
        <ol className="co-less">
          {c.less.map((l) => (
            <li key={l.name} data-reveal="">
              <h3>{l.name}</h3>
              <p>{l.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <Faq title="Asked about the price." list={c.qa} />

      <nav className="co-next" aria-label="Read next">
        {hire ? (
          <a href={`/hire/${hire.slug}`} data-reveal="" data-cursor="Open the sheet">
            <span className="mono">Who builds it</span>
            <b>
              {hire.h1.thin} {hire.h1.solid}
            </b>
            <i aria-hidden="true">→</i>
          </a>
        ) : null}
        {others.map((o) => (
          <a key={o.slug} href={`/cost/${o.slug}`} data-reveal="" data-cursor="Open the guide">
            <span className="mono">
              {o.lcd.over.startsWith("Fixed") ? "Fixed" : "From about"} {money(o.lcd.usd)}
            </span>
            <b>
              <Whole text={o.h1} />
            </b>
            <i aria-hidden="true">→</i>
          </a>
        ))}
        {notes.map((n) => (
          <a key={n.slug} href={`/blog/${n.slug}`} data-reveal="" className="co-next__note">
            <span className="mono">Field note</span>
            <b>{n.title}</b>
            <i aria-hidden="true">→</i>
          </a>
        ))}
      </nav>

      <a className="co-cta" href={`/contact?from=${from}`} data-cursor="Opens the form">
        <span className="co-cta__op" aria-hidden="true">
          =
        </span>
        <b>Get a fixed price.</b>
        <span>Send a few lines about what you need. You get a written scope and a fixed price before any work starts.</span>
      </a>

      <Door to="/pricing" />
      <Foot />
    </main>
  );
}
