/** The return link under the header on case studies, the blog, contact and 404. */
export function SubHeader({ back }: { back: { href: string; label: string } }) {
  return (
    <nav className="case-header" aria-label="Back">
      <a className="case-return mono" href={back.href} data-magnetic="">
        ← {back.label}
      </a>
    </nav>
  );
}
