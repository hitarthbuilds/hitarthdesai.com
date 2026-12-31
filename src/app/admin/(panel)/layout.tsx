import Link from "next/link";
import { requireAdmin } from "@/lib/engine/auth";
import { q } from "@/lib/engine/db";
import { getSettings } from "@/lib/engine/settings";
import { signOut } from "../actions";
import { Nav, ThemeToggle } from "../client";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const [settings, [waiting]] = await Promise.all([
    getSettings(),
    q<{ enquiries: number; failed: number }>(
      `select (select count(*)::int from enquiries where not done) as enquiries, (select count(*)::int from emails where status = 'failed') as failed`,
    ),
  ]);
  return (
    <div className="adm-shell">
      <aside className="adm-side">
        <Link href="/admin" className="adm-brand">
          <span className="adm-mark" aria-hidden="true">
            H
          </span>
          <span>
            <b>Studio admin</b>
            <small>hitarthdesai.com</small>
          </span>
        </Link>
        <Nav
          badges={{
            home: { n: waiting.enquiries, label: waiting.enquiries === 1 ? "enquiry to answer" : "enquiries to answer" },
            outbox: { n: waiting.failed, tone: "bad", label: waiting.failed === 1 ? "email failed" : "emails failed" },
          }}
        />
        <div className="adm-side-foot">
          <Link href="/admin" className={`adm-engine ${settings.paused ? "" : "on"}`}>
            <i aria-hidden="true" />
            <span>
              <b>{settings.paused ? "Sending is off" : "Sending is on"}</b>
              <small>{settings.paused ? "Nothing goes out" : `Up to ${settings.dailyCap} emails a day`}</small>
            </span>
          </Link>
          <div className="adm-side-row">
            <a href="/" target="_blank" rel="noreferrer">
              View the site ↗
            </a>
            <ThemeToggle />
          </div>
          <form action={signOut}>
            <button className="adm-out" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="adm-page">{children}</main>
    </div>
  );
}
