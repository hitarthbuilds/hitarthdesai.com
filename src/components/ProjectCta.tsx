/** Closes a post with a way to get in touch. `from` tells Hitarth which page someone was reading. */
export function ProjectCta({ from }: { from: string }) {
  return (
    <aside className="project-cta" data-tone="hi" aria-labelledby="project-cta-heading">
      <div>
        <h2 id="project-cta-heading">Building something like this?</h2>
        <p>I take on contract work: AI features, document extraction, SaaS products, web apps and websites. Remote, worldwide.</p>
      </div>
      <a href={`/contact?from=${encodeURIComponent(from)}`} data-track="contact_click" data-track-method="form">
        Tell me about your project →
      </a>
    </aside>
  );
}
