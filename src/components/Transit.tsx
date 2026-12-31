"use client";

import { useEffect, useRef } from "react";
import { usePath } from "@/lib/path";

type Kind = "disc" | "strips" | "cols" | "split" | "iris" | "flood" | "sheet";
type Route = { kind: Kind; label: string; n: string };

const ROUTES: { test: RegExp; route: Route }[] = [
  { test: /^\/$/, route: { kind: "disc", label: "Home", n: "00" } },
  { test: /^\/services/, route: { kind: "strips", label: "Services", n: "01" } },
  { test: /^\/work/, route: { kind: "cols", label: "Work", n: "02" } },
  { test: /^\/projects\//, route: { kind: "sheet", label: "Case study", n: "02" } },
  { test: /^\/pricing/, route: { kind: "split", label: "Plans", n: "03" } },
  { test: /^\/about/, route: { kind: "iris", label: "About", n: "04" } },
  { test: /^\/contact/, route: { kind: "flood", label: "Contact", n: "05" } },
  { test: /^\/blog/, route: { kind: "sheet", label: "Field notes", n: "06" } },
];
const routeOf = (path: string): Route => ROUTES.find((r) => r.test.test(path))?.route ?? { kind: "sheet", label: "Hitarth Desai", n: "—" };

/**
 * Page changes. A click on an in-site link raises a sheet over the screen with the name of the page
 * being opened, then navigates; the next page starts covered (the boot script adds .nav-in before
 * first paint) and the sheet lifts once it is live. The sheet is paper, or ink for the work and the
 * notes (the kind below picks which). It also raises .intro-done, the signal the rest of the page
 * waits on, when no opening screen is playing. Reduced motion and other browsers' back-forward
 * cache get plain navigation.
 */
export function Transit() {
  const pathname = usePath();
  const ref = useRef<HTMLDivElement>(null);
  const here = routeOf(pathname);

  useEffect(() => {
    const root = document.documentElement;
    const el = ref.current!;
    const name = el.querySelector<HTMLElement>(".pt-name")!;
    const num = el.querySelector<HTMLElement>(".pt-n")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
    const ready = () => root.classList.add("intro-done");
    const booting = pathname === "/" && !root.classList.contains("intro-skip");

    if (root.classList.contains("nav-in")) {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          root.classList.add("nav-go");
          if (!booting) later(ready, 120);
          later(() => root.classList.remove("nav-in", "nav-go"), 950);
        }),
      );
    } else if (!booting) ready();

    const warmed = new Set<string>();
    const internal = (a: HTMLAnchorElement | null | undefined) => {
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return null;
      if (/^\/(admin|unsubscribe|api)(\/|$)/.test(url.pathname) || /\.[a-z0-9]{2,5}$/i.test(url.pathname)) return null;
      return url;
    };
    // The destination is fetched as soon as a link is pointed at (or, on touch, tapped), so the
    // page is usually already there when the curtain has closed.
    const warm = (url: URL) => {
      if (warmed.has(url.pathname)) return;
      warmed.add(url.pathname);
      const link = document.createElement("link");
      link.rel = "prefetch";
      link.href = url.href;
      document.head.appendChild(link);
    };
    const onOver = (e: PointerEvent) => {
      const url = internal((e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]"));
      if (url) warm(url);
    };
    const onClick = (e: MouseEvent) => {
      if (reduced || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      const url = internal(a);
      if (!a || !url || root.classList.contains("nav-out")) return;
      e.preventDefault();
      warm(url);
      const to = routeOf(url.pathname);
      el.dataset.kind = to.kind;
      name.textContent = a.dataset.ptLabel ?? to.label;
      num.textContent = to.n;
      el.style.setProperty("--px", `${e.clientX}px`);
      el.style.setProperty("--py", `${e.clientY}px`);
      try {
        sessionStorage.setItem("hd-nav", "1");
        // The top layer, so the curtain also covers the open menu.
        el.showPopover?.();
      } catch {}
      window.__lenis?.stop();
      root.classList.add("nav-out");
      later(() => location.assign(url.href), 620);
    };
    // A page restored from the back-forward cache comes back exactly as it was left: covered.
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      root.classList.remove("nav-out", "nav-in", "nav-go");
      try {
        el.hidePopover?.();
        sessionStorage.removeItem("hd-nav");
      } catch {}
      el.dataset.kind = here.kind;
      name.textContent = here.label;
      num.textContent = here.n;
      window.__lenis?.start();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("pointerover", onOver, { passive: true });
    addEventListener("pageshow", onShow);
    return () => {
      timers.forEach(clearTimeout);
      document.removeEventListener("click", onClick);
      document.removeEventListener("pointerover", onOver);
      removeEventListener("pageshow", onShow);
    };
  }, [pathname, here.kind, here.label, here.n]);

  return (
    <div className="pt" ref={ref} data-kind={here.kind} popover="manual" aria-hidden="true" suppressHydrationWarning>
      <div className="pt-fill" />
      <div className="pt-bars">
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </div>
      <p className="pt-label">
        <span className="pt-n mono" suppressHydrationWarning>
          {here.n}
        </span>
        <span className="pt-name dx" suppressHydrationWarning>
          {here.label}
        </span>
      </p>
    </div>
  );
}
