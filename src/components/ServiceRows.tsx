import { SERVICES } from "@/content/services";

/**
 * The services as oversized rows. The name leans into italic and fills with the gradient under
 * the pointer, and on its own for whichever row is passing the middle of the screen (Motion.tsx).
 */
export function ServiceRows({ base = "/services" }: { base?: string }) {
  return (
    <ol className="sv-rows" data-lit-list="">
      {SERVICES.map((s, i) => (
        <li key={s.key} data-reveal="up" style={{ "--delay": `${i * 50}ms` } as React.CSSProperties}>
          <a className="sv-row" data-lit-item="" href={`${base}#${s.key}`}>
            <span className="sv-n mono">{String(i + 1).padStart(2, "0")}</span>
            <span className="sv-name dx">{s.name}</span>
            <span className="sv-line">{s.line}</span>
            <span className="sv-arrow" aria-hidden="true">
              →
            </span>
          </a>
        </li>
      ))}
    </ol>
  );
}
