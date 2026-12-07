import Link from "next/link";
import { requireAdmin } from "@/lib/engine/auth";
import { getSettings } from "@/lib/engine/settings";
import { signOut } from "../actions";
import { NavTabs } from "../client";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const settings = await getSettings();
  return (
    <>
      <header className="adm-top">
        <div className="adm-top-in">
          <Link href="/admin" className="adm-logo" title={settings.paused ? "Sending is off" : "Sending is on"}>
            <i className={settings.paused ? "" : "on"} /> Client outreach
          </Link>
          <NavTabs />
          <form action={signOut}>
            <button className="btn btn-quiet" type="submit">Sign out</button>
          </form>
        </div>
      </header>
      <main className="adm-page">{children}</main>
    </>
  );
}
