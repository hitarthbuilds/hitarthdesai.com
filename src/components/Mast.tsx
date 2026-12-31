"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Clock } from "./Clock";

const LINKS = [
  { href: "/", label: "Home", image: "/media/portraits/stairwell.webp" },
  { href: "/services", label: "Services", image: "/media/specimens/svc-arch.webp" },
  { href: "/work", label: "Work", image: "/work/live/seerflow.webp" },
  { href: "/pricing", label: "Plans", image: "/media/specimens/svc-saas.webp" },
  { href: "/about", label: "About", image: "/media/portraits/lifting-chalk.webp" },
  { href: "/blog", label: "Field notes", image: "/media/notes/ai-explains-backend-computes-seerflow.webp" },
  { href: "/contact", label: "Contact", image: "/media/portraits/soundcheck.webp" },
];
const BAR = [
  { href: "/work", label: "Work" },
  { href: "/services", label: "Services" },
  { href: "/pricing", label: "Plans" },
  { href: "/blog", label: "Notes" },
  { href: "/about", label: "About" },
];

const isHere = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`) || (href === "/work" && path.startsWith("/projects/")));

function Roll({ children }: { children: string }) {
  return (
    <span className="roll">
      <span>{children}</span>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}

/**
 * Fixed header on every page: the H mark and name, the main pages, where the work is done from,
 * and the button that starts a project. It takes the colours of the section under it (paper over
 * paper, ink over ink) and tucks away while you read downwards. Narrow screens get a full-screen
 * menu in a native dialog, which marks the page you are on, previews a photograph per link and
 * staggers in.
 */
export function Mast() {
  const pathname = usePathname() ?? "/";
  const dialog = useRef<HTMLDialogElement>(null);
  const previousFocus = useRef<Element | null>(null);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [dark, setDark] = useState(false);
  const current = Math.max(0, LINKS.findIndex((l) => isHere(pathname, l.href)));

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const onClose = () => {
      setOpen(false);
      document.body.classList.remove("menu-open");
      if (!document.documentElement.classList.contains("nav-out")) window.__lenis?.start();
      if (previousFocus.current instanceof HTMLElement && previousFocus.current.isConnected) previousFocus.current.focus({ preventScroll: true });
    };
    d.addEventListener("close", onClose);

    // Tuck the header away while reading downwards; bring it back on any upward scroll.
    // The header reads the tone of whatever section sits under it.
    const tone = () => {
      for (const el of document.elementsFromPoint(innerWidth / 2, 30)) {
        if (el.closest(".mast, dialog, .pt, .boot, .page-line")) continue;
        const t = el.closest<HTMLElement>("[data-tone]")?.dataset.tone;
        setDark(t === "dark" || t === "night" || t === "red");
        return;
      }
    };
    let last = scrollY;
    let queued = false;
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const y = scrollY;
        // On a phone the bar stays, so the way to the contact form is always one tap away.
        if (Math.abs(y - last) > 6) setHidden(innerWidth >= 900 && y > last && y > 240);
        last = y;
        tone();
      });
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    tone();
    const settle = setTimeout(tone, 400);
    return () => {
      clearTimeout(settle);
      d.removeEventListener("close", onClose);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  const openMenu = () => {
    const d = dialog.current;
    if (!d || typeof d.showModal !== "function") {
      location.assign("/work");
      return;
    }
    previousFocus.current = document.activeElement;
    setPreview(current);
    d.showModal();
    window.__lenis?.stop();
    document.body.classList.add("menu-open");
    setOpen(true);
    d.querySelector<HTMLButtonElement>(".menu-close")?.focus();
  };

  return (
    <>
      <a className="skip-main" href="#main">
        Skip to content
      </a>
      <header className={`mast${hidden && !open ? " mast--away" : ""}`} data-on={dark ? "dark" : "light"} aria-label="Site navigation">
        <a className="brand" href="/" aria-label="Hitarth Desai, home">
          <svg className="brand-mark" viewBox="0 0 48 48" width={38} height={38} aria-hidden="true">
            <path fill="currentColor" d="M9 8h10v12h10V8h10v32H29V28H19v12H9z" />
            <path className="brand-cut" d="M7 39 41 9" fill="none" strokeWidth="3" />
            <path d="M2 43.5 7.4 38.6M40.6 9.4 46 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span className="brand-name">
            <b>Hitarth Desai</b>
            <span>AI systems engineer</span>
          </span>
        </a>
        <nav className="mast-nav" aria-label="Main pages">
          {BAR.map((l) => (
            <a key={l.href} href={l.href} aria-current={isHere(pathname, l.href) ? "page" : undefined}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="mast-actions">
          <span className="mast-where">
            India <i aria-hidden="true">—</i> Worldwide
          </span>
          <a className="contact-pill" href="/contact" data-track="contact_click" data-track-method="form">
            <span className="pill-long">Let’s build</span>
            <span className="pill-short">Contact</span>
            <i aria-hidden="true">→</i>
          </a>
          <button className="menu-button" type="button" aria-controls="site-menu" aria-expanded={open} aria-haspopup="dialog" onClick={openMenu}>
            Menu
            <i aria-hidden="true" />
          </button>
        </div>
      </header>
      <i className="page-line" aria-hidden="true" />
      <dialog id="site-menu" ref={dialog} aria-labelledby="menu-name" data-lenis-prevent="">
        <div className="menu-head">
          <strong id="menu-name">Navigation</strong>
          <button type="button" className="menu-close" onClick={() => dialog.current?.close()}>
            <Roll>Close</Roll> <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className="menu-main">
          <nav aria-label="Main menu">
            {LINKS.map((l, i) => (
              <a key={l.href} href={l.href} style={{ "--i": i } as React.CSSProperties} aria-current={current === i ? "page" : undefined} onPointerEnter={() => setPreview(i)} onFocus={() => setPreview(i)}>
                <span className="menu-index" aria-hidden="true">
                  {String(i).padStart(2, "0")}
                </span>
                <span className="menu-label dx">{l.label}</span>
              </a>
            ))}
          </nav>
          <div className="menu-image" aria-hidden="true">
            {LINKS.map((l, i) => (
              <img key={l.href} src={l.image} alt="" width={1024} height={1280} className={i === preview ? "is-active" : undefined} loading="lazy" decoding="async" />
            ))}
            <p className="mono">
              <span>
                {String(preview).padStart(2, "0")} / {String(LINKS.length - 1).padStart(2, "0")}
              </span>
              <span>{LINKS[preview].label}</span>
            </p>
          </div>
        </div>
        <div className="menu-foot">
          <span>
            Surat, India · <Clock />
          </span>
          <span className="menu-social">
            <a href="/Hitarth-Desai-Resume.pdf" download="Hitarth-Desai-Resume.pdf">
              Résumé
            </a>
            <a href="https://www.linkedin.com/in/hitarth-desai10/">LinkedIn</a>
            <a href="https://github.com/hitarthbuilds">GitHub</a>
            <a href="https://x.com/hitarthbuilds">X</a>
          </span>
        </div>
      </dialog>
    </>
  );
}
