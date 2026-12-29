"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useFormStatus } from "react-dom";

/** Tabs in the admin top bar; the current section is highlighted. */
export function NavTabs() {
  const path = usePathname() ?? "";
  const tabs = [
    { href: "/admin", label: "Home", active: path === "/admin" },
    { href: "/admin/leads", label: "Companies", active: path.startsWith("/admin/leads") },
    { href: "/admin/outbox", label: "Emails", active: path.startsWith("/admin/outbox") },
    { href: "/admin/analytics", label: "Visitors", active: path.startsWith("/admin/analytics") },
    { href: "/admin/settings", label: "Settings", active: path.startsWith("/admin/settings") },
  ];
  return (
    <nav className="adm-tabs" aria-label="Admin">
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={tab.active ? "page" : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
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
    <button {...rest} type="submit" name={name} value={value} formAction={formAction} disabled={status.pending || rest.disabled}>
      {mine ? busy : children}
    </button>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState("Copy");
  return (
    <button
      type="button"
      className="btn btn-quiet"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setLabel("Copied");
        } catch {
          setLabel("Couldn’t copy");
        }
        setTimeout(() => setLabel("Copy"), 2000);
      }}
    >
      {label}
    </button>
  );
}
