import Link from "next/link";
import { RANGES, ga4Configured } from "@/lib/ga4";
import { PERIODS } from "@/lib/insights";
import { ModelView } from "./model";
import { MoneyView } from "./money";
import { OutreachView } from "./outreach";
import { Search } from "./search";
import { Visitors } from "./visitors";

export const metadata = { title: "Analytics" };

const VIEWS = [
  ["visitors", "Visitors"],
  ["search", "Search"],
  ["outreach", "Outreach"],
  ["money", "Money"],
  ["model", "Model"],
] as const;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ view?: string; days?: string; where?: string }> }) {
  const params = await searchParams;
  // Without Google Analytics connected, open on the numbers the panel has itself.
  const view = VIEWS.find(([key]) => key === params.view)?.[0] ?? (ga4Configured() ? "visitors" : "outreach");
  const requested = Number(params.days);
  return (
    <>
      <header className="now-head">
        <div>
          <h1>Analytics</h1>
        </div>
      </header>
      <div className="stack">
        <nav className="chips views" aria-label="View">
          {VIEWS.map(([key, label]) => (
            <Link key={key} href={`/admin/analytics?view=${key}`} aria-current={key === view ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        {view === "visitors" && <Visitors days={RANGES.find((d) => d === requested) ?? 28} abroad={params.where === "abroad"} />}
        {view === "search" && <Search />}
        {view === "outreach" && <OutreachView days={PERIODS.find((d) => d === requested) ?? 90} />}
        {view === "money" && <MoneyView />}
        {view === "model" && <ModelView />}
      </div>
    </>
  );
}
