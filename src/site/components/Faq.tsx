import type { Qa } from "@/site/lib/seo";
import "@/app/(site)/parts/faq.css";

/* Short questions with short answers, in plain view. The same words are given to search and answer engines (faqPage in lib/seo.ts). */
export default function Faq({ title, list, id = "answers" }: { title: string; list: Qa[]; id?: string }) {
  return (
    <section className="faq" id={id} aria-labelledby={`${id}-title`}>
      <p className="faq__kick mono" data-reveal="">
        <b>Quick answers</b>
        <span>{String(list.length).padStart(2, "0")} questions</span>
      </p>
      <h2 className="faq__title" id={`${id}-title`} data-reveal="">
        {title}
      </h2>
      <dl className="faq__list">
        {list.map((x) => (
          <div key={x.q} data-reveal="">
            <dt>{x.q}</dt>
            <dd>{x.a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
