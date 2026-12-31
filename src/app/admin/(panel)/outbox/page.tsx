import Link from "next/link";
import { q } from "@/lib/engine/db";
import { getSettings } from "@/lib/engine/settings";
import { cancelEmail, retryEmail } from "../../actions";
import { Submit } from "../../client";
import { Avatar, ago, when } from "../../ui";

export const metadata = { title: "Emails" };

type Row = { id: string; lead_id: string; company: string; step: number; to_email: string; subject: string; status: string; send_after: string; sent_at: string | null; error: string | null };
const STEP = ["First email", "Follow-up 1", "Follow-up 2"];
const TABS = {
  upcoming: { label: "Going out", note: "Lined up to send. Follow-ups only go out if the company hasn’t replied by then." },
  sent: { label: "Sent", note: "Everything sent so far. Copies are also in your Gmail Sent folder." },
  failed: { label: "Failed", note: "Gmail refused these. Press Retry once the problem is fixed." },
} as const;

export default async function OutboxPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: raw } = await searchParams;
  const tab = raw && raw in TABS ? (raw as keyof typeof TABS) : "upcoming";
  const where = {
    upcoming: `e.status = 'scheduled' and l.status in ('queued', 'contacted') order by e.send_after, e.id`,
    sent: `e.status = 'sent' order by e.sent_at desc`,
    failed: `e.status = 'failed' order by e.id desc`,
  }[tab];
  const [rows, counts, settings] = await Promise.all([
    q<Row>(
      `select e.id, e.lead_id, l.company, e.step, e.to_email, e.subject, e.status, e.send_after, e.sent_at, e.error
       from emails e join leads l on l.id = e.lead_id where ${where} limit 300`,
    ),
    q<{ upcoming: number; sent: number; failed: number }>(
      `select count(*) filter (where e.status = 'scheduled' and l.status in ('queued', 'contacted'))::int as upcoming,
              count(*) filter (where e.status = 'sent')::int as sent,
              count(*) filter (where e.status = 'failed')::int as failed
       from emails e join leads l on l.id = e.lead_id`,
    ),
    getSettings(),
  ]);
  const describe = (row: Row) => {
    if (tab === "sent") return when(row.sent_at);
    if (tab === "failed") return <span style={{ color: "var(--bad)" }}>{row.error}</span>;
    if (/infinity/i.test(String(row.send_after))) return `${row.step ? "After the email before, if no reply" : "Next sending window"}`;
    return new Date(row.send_after).getTime() <= Date.now() ? "Next sending window" : `${when(row.send_after)} (${ago(row.send_after)})`;
  };

  return (
    <>
      <header className="now-head">
        <div>
          <h1>Emails</h1>
        </div>
      </header>
      <div className="stack">
        {settings.paused && tab === "upcoming" && rows.length > 0 && (
          <div className="notice notice-warn">
            Sending is off. <Link href="/admin">Turn it on</Link>
          </div>
        )}
        <div>
          <nav className="chips">
            {(Object.keys(TABS) as (keyof typeof TABS)[]).map((key) => (
              <Link key={key} href={`/admin/outbox?tab=${key}`} aria-current={tab === key ? "page" : undefined}>
                {TABS[key].label}
                <b>{counts[0]?.[key] ?? 0}</b>
              </Link>
            ))}
          </nav>
        </div>
        <section className="card" style={{ padding: 0 }}>
          <div className="table-wrap">
            <table className="tbl-stack">
              <thead>
                <tr>
                  <th>To</th>
                  <th>Email</th>
                  <th>{tab === "sent" ? "Sent" : tab === "failed" ? "What went wrong" : "When"}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="co">
                        <Avatar name={row.company} />
                        <div>
                          <Link href={`/admin/leads/${row.lead_id}`}>
                            <strong>{row.company}</strong>
                          </Link>
                          <div className="small muted">{row.to_email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="clip" title={row.subject} data-label={STEP[row.step]}>
                      <div className="small muted tbl-wide">{STEP[row.step]}</div>
                      {row.step ? `Re: ${row.subject}` : row.subject}
                    </td>
                    <td className="small" data-label={tab === "sent" ? "Sent" : tab === "failed" ? "Problem" : "When"}>
                      {describe(row)}
                    </td>
                    <td className="row-end">
                      {tab === "upcoming" && (
                        <form action={cancelEmail}>
                          <input type="hidden" name="id" value={row.id} />
                          <Submit className="btn btn-quiet btn-danger" busy="Cancelling…">
                            Don’t send
                          </Submit>
                        </form>
                      )}
                      {tab === "failed" && (
                        <form action={retryEmail}>
                          <input type="hidden" name="id" value={row.id} />
                          <Submit className="btn" busy="Retrying…">
                            Retry
                          </Submit>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="empty">
                      Nothing here yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
