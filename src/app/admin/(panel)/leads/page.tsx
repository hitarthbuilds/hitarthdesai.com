import Link from "next/link";
import { q } from "@/lib/engine/db";
import { SOURCE_NAMES } from "@/lib/engine/sources";
import { LEAD_GROUPS, type Lead, type LeadGroup } from "@/lib/engine/store";
import { FitPill, Flash, MailCheck, StatusPill, ago } from "../../ui";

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
      <div className="adm-intro" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1>Companies</h1>
          <p>Every company found on the job boards, with what the AI thought of it. Click one to see and edit its email.</p>
        </div>
        <form method="get" action="/admin/leads" className="btn-row">
          <input type="search" name="q" defaultValue={search ?? ""} placeholder="Search company, role or email" style={{ width: 260 }} />
          <button className="btn" type="submit">Search</button>
        </form>
      </div>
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
          <p className="chip-note">{group === "all" ? "Everything found so far, best fits first." : LEAD_GROUPS[group].note}</p>
        </div>

        <section className="card" style={{ padding: 0 }}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Fit</th>
                  <th>Where it stands</th>
                  <th>Email to</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <Link href={`/admin/leads/${lead.id}`}>
                        <strong>{lead.company}</strong>
                      </Link>
                      <div className="small" style={{ color: "var(--ink2)" }}>
                        {[lead.role, lead.location].filter(Boolean).join(" · ") || "Role not stated"}
                      </div>
                      <div className="small muted">
                        {SOURCE_NAMES[lead.source as keyof typeof SOURCE_NAMES] ?? lead.source} · posted {ago(lead.posted_at ?? lead.created_at)}
                      </div>
                    </td>
                    <td>
                      <FitPill score={lead.score} />
                    </td>
                    <td>
                      <StatusPill status={lead.status} />
                      {lead.reason && <div className="why">{lead.reason}</div>}
                    </td>
                    <td className="small clip">
                      {lead.contact_email ? (
                        <>
                          {lead.contact_email}
                          <MailCheck state={lead.email_check} note={lead.email_check_note} />
                        </>
                      ) : (
                        <span className="muted">none yet</span>
                      )}
                    </td>
                  </tr>
                ))}
                {leads.length === 0 && (
                  <tr>
                    <td colSpan={4} className="empty">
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
