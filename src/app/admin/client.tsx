"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

const ICONS = {
  home: "M13.2 3 5.5 13.2h5.3L10 21l8.5-11h-5.6L13.2 3Z",
  income: "M7 5h10M7 9.5h10M7 5h2.5a4.2 4.2 0 0 1 0 8.5H7l7.5 6.5",
  companies: "M4 20V6.5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1V20M13 10h5.5a1 1 0 0 1 1 1v9M3 20h18M7.5 9.5h2M7.5 13h2M7.5 16.5h2M16 14h1M16 17h1",
  emails: "M20.5 4 3.5 10.6l6.2 2.3M20.5 4l-5.6 16-5.2-7.1M20.5 4 9.7 12.9",
  visitors: "M4 20V10.5M9.3 20V4M14.7 20v-6.5M20 20V8",
  testimonials: "M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-6.2L8.5 19.6V16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5ZM8 9.2h8M8 12.2h5",
  settings: "M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1M15 5v4M9 10v4M17 15v4",
} as const;

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

type Badge = { n: number; tone?: "bad"; label: string };
const GROUPS: { title: string; items: { href: string; label: string; icon: keyof typeof ICONS; key: string }[] }[] = [
  {
    title: "Today",
    items: [
      { href: "/admin", label: "Next", icon: "home", key: "home" },
      { href: "/admin/income", label: "Income", icon: "income", key: "income" },
    ],
  },
  {
    title: "Outreach",
    items: [
      { href: "/admin/leads", label: "Companies", icon: "companies", key: "leads" },
      { href: "/admin/outbox", label: "Emails", icon: "emails", key: "outbox" },
    ],
  },
  {
    title: "Your site",
    items: [
      { href: "/admin/analytics", label: "Analytics", icon: "visitors", key: "analytics" },
      { href: "/admin/testimonials", label: "Testimonials", icon: "testimonials", key: "testimonials" },
    ],
  },
  { title: "Set up", items: [{ href: "/admin/settings", label: "Settings", icon: "settings", key: "settings" }] },
];

/** The panel's sections, down the side on a wide screen and across the top on a narrow one. */
export function Nav({ badges = {} }: { badges?: Record<string, Badge | undefined> }) {
  const path = usePathname() ?? "";
  return (
    <nav className="adm-nav" aria-label="Admin">
      {GROUPS.map((group) => (
        <div key={group.title} className="adm-nav-group">
          <p>{group.title}</p>
          {group.items.map((item) => {
            const active = item.href === "/admin" ? path === "/admin" : path.startsWith(item.href);
            const badge = badges[item.key];
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}>
                <Icon name={item.icon} />
                <span>{item.label}</span>
                {badge && badge.n > 0 && (
                  <b className={badge.tone ?? ""} title={badge.label}>
                    {badge.n}
                    <span className="sr">{` ${badge.label}`}</span>
                  </b>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Switches the panel between its dark and light looks; the choice is kept on this device. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    if (document.getElementById("adm")?.dataset.theme === "light") setTheme("light");
  }, []);
  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    const root = document.getElementById("adm");
    if (root) root.dataset.theme = next;
    try {
      localStorage.setItem("adm-theme", next);
    } catch {
      // Private windows can refuse storage; the look still changes for this visit.
    }
  };
  return (
    <button type="button" className="adm-theme" onClick={flip} aria-label={theme === "dark" ? "Switch to the light look" : "Switch to the dark look"} title={theme === "dark" ? "Light look" : "Dark look"}>
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {theme === "dark" ? <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z" /> : <path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7Z" />}
      </svg>
    </button>
  );
}

type SubmitProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: string };

/**
 * A submit button that says what's happening while its form is being handled, so slow actions
 * (a full engine run takes minutes) don't look broken.
 */
export function Submit({ busy = "Working…", children, formAction, name, value, ...rest }: SubmitProps) {
  const status = useFormStatus();
  const mine =
    status.pending &&
    (formAction ? status.action === formAction : name ? status.data?.get(name) === value : true);
  return (
    <button {...rest} type="submit" name={name} value={value} formAction={formAction} disabled={status.pending || rest.disabled} aria-busy={mine || undefined}>
      {mine ? busy : children}
    </button>
  );
}
