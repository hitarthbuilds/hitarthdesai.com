import { CUSTOM, PLANS } from "@/content/services";

/** The two fixed-price plans as tickets, and the quoted work beside them. */
export function PlanCards({ full = false }: { full?: boolean }) {
  return (
    <div className={`pl-cards${full ? " pl-cards--full" : ""}`}>
      {PLANS.map((p, i) => (
        <article key={p.key} className="pl-card" id={p.key} data-reveal="up" style={{ "--delay": `${i * 90}ms` } as React.CSSProperties}>
          <p className="mono pl-top">
            <span>Plan {String(i + 1).padStart(2, "0")}</span>
            <span>{p.unit}</span>
          </p>
          <h3 className="pl-name dx">{p.name}</h3>
          <p className="pl-price dx">
            {p.price}
            {p.key === "care-plan" && <small className="mono">/mo</small>}
          </p>
          <p className="pl-line">{p.line}</p>
          {full && (
            <ul className="pl-list">
              {p.includes.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          <a className="btn pl-cta" href={`/contact?from=${encodeURIComponent(`plan:${p.key}`)}`} data-track="contact_click" data-track-method="form" data-track-plan={p.key}>
            <span className="roll">
              <span>{p.cta}</span>
              <span aria-hidden="true">{p.cta}</span>
            </span>
            <i aria-hidden="true">→</i>
          </a>
        </article>
      ))}
      {full && (
        <article className="pl-card pl-card--custom" id="custom" data-reveal="up" style={{ "--delay": "180ms" } as React.CSSProperties}>
          <p className="mono pl-top">
            <span>Plan 03</span>
            <span>{CUSTOM.unit}</span>
          </p>
          <h3 className="pl-name dx">{CUSTOM.name}</h3>
          <p className="pl-price dx">{CUSTOM.price}</p>
          <p className="pl-line">{CUSTOM.line}</p>
          <a className="btn pl-cta" href="/contact?from=plan%3Acustom" data-track="contact_click" data-track-method="form" data-track-plan="custom">
            <span className="roll">
              <span>{CUSTOM.cta}</span>
              <span aria-hidden="true">{CUSTOM.cta}</span>
            </span>
            <i aria-hidden="true">→</i>
          </a>
        </article>
      )}
    </div>
  );
}
