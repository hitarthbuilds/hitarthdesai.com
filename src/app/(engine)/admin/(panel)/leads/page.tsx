import Link from "next/link";
import { q } from "@/lib/engine/db";
import { LEAD_GROUPS, type Lead, type LeadGroup } from "@/lib/engine/store";
import { Avatar, Flash, MailCheck, Score, StatusPill, ago } from "../../ui";

export const metadata = { title: "Companies" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ group?: string; q?: string; ok?: string; err?: string }> }) {
  const params = await searchParams;
  const search = params.q?.trim() || null;
  const counts = await q<{ status: string; n: number }>(`select status, count(*)::int as n from leads group by status`);
  const groupCount = (g: LeadGroup) => LEAD_GROUPS[g].statuses.reduce((sum, s) => sum + (counts.find((c) => c.status === s)?.n ?? 0), 0);
  const total = counts.reduce((sum, c) => sum + c.n, 0);

  const requested = params.group && (params.group === "all" || params.group in LEAD_GROUPS) ? params.group : null;
  const group = (requested ?? (search ? "all" : groupCount("good") > 0 ? "good" : "all")) as LeadGroup | "all";
  const statuses = group === "all" ? null : [...LEAD_GROUPS[group].statuses];

  const leads = await q<Lead>(
    `select id, source, company, role, location, contact_email, email_check, email_check_note, score, status, posted_at, created_at, reason
     from leads
     where ($1::text[] is null or status = any($1::text[]))
       and ($2::text is null or company ilike '%' || $2 || '%' or role ilike '%' || $2 || '%' or contact_email ilike '%' || $2 || '%')
     order by score desc nulls last, posted_at desc nulls last, id desc
     limit 300`,
    [statuses, search],
  );
  const href = (g: string) => `/admin/leads?group=${g}${search ? `&q=${encodeURIComponent(search)}` : ""}`;

  return (
    <>
      <header className="now-head">
        <div>
          <h1>Companies</h1>
        </div>
        <form method="get" action="/admin/leads" className="search">
          <input type="search" name="q" defaultValue={search ?? ""} placeholder="Search company, role or email" aria-label="Search companies" />
          <button className="btn" type="submit">
            Search
          </button>
        </form>
      </header>
      <div className="stack">
        <Flash ok={params.ok} err={params.err} />
        <div>
          <nav className="chips" aria-label="Show">
            {(Object.keys(LEAD_GROUPS) as LeadGroup[]).map((key) => (
              <Link key={key} href={href(key)} aria-current={group === key ? "page" : undefined}>
                {LEAD_GROUPS[key].label}
                <b>{groupCount(key)}</b>
              </Link>
            ))}
            <Link href={href("all")} aria-current={group === "all" ? "page" : undefined}>
              All<b>{total}</b>
            </Link>
          </nav>
        </div>

        <section className="card" style={{ padding: 0 }}>
          <div className="table-wrap">
            <table className="tbl-stack tbl-leads">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Fit</th>
                  <th>Stands</th>
                  <th>Email</th>
                  <th>Posted</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <div className="co">
                        <Avatar name={lead.company} />
                        <div>
                          <Link href={`/admin/leads/${lead.id}`} className="row-link">
                            <strong>{lead.company}</strong>
                          </Link>
                          <div className="small co-role">{[lead.role, lead.location].filter(Boolean).join(" · ") || "Role not stated"}</div>
                        </div>
                      </div>
                    </td>
                    <td className="lead-fit">
                      <Score score={lead.score} />
                    </td>
                    <td className="lead-stands">
                      <StatusPill status={lead.status} />
                    </td>
                    <td className="small clip tbl-wide">
                      {lead.contact_email ? (
                        <>
                          {lead.contact_email}
                          <MailCheck state={lead.email_check} note={lead.email_check_note} />
                        </>
                      ) : (
                        <span className="muted">none yet</span>
                      )}
                    </td>
                    <td className="small muted tbl-wide" style={{ whiteSpace: "nowrap" }}>
                      {ago(lead.posted_at ?? lead.created_at)}
                    </td>
                  </tr>
                ))}
                {leads.length === 0 && (
                  <tr>
                    <td colSpan={5} className="empty">
                      {search ? "No companies match that search." : "None here yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
        {leads.length === 300 && <p className="muted small">Showing the first 300. Search to find a specific company.</p>}
      </div>
    </>
  );
}
