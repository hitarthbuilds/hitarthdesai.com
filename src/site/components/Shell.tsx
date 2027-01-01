"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Lenis from "lenis";
import { faceOf, Gate } from "@/site/lib/gate";
import { finePointer, gsap, reduced, ScrollTrigger, seenBefore } from "@/site/lib/motion";
import { pages, routeFor, type Route } from "@/site/lib/routes";
import { usePath } from "@/site/lib/path";
import { getLenis, scrollToId, scrollToY, setLenis } from "@/site/lib/scroll";
import { store } from "@/site/lib/store";
import Cursor from "./Cursor";
import Loader from "./Loader";

/*
  The one thing every page shares: the bar at the top, and the curtain between pages.
  Each destination has its own curtain (lib/routes.ts). Client pages open through a letter cut out of colour.
*/

type At = { x: number; y: number };
type Go = (href: string, at?: At) => void;
const GoCtx = createContext<Go>(() => {});
/* Travel to another page with its curtain, from code. Ordinary <a> links do this on their own. */
export const useGo = () => useContext(GoCtx);

/* The bar's height. The work page's bands start below it, and so do the curtain's. */
export const NAV_H = 84;

const clean = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);
const frames = (n: number) => new Promise<void>((res) => {
  const step = () => (n-- > 0 ? requestAnimationFrame(step) : res());
  step();
});
const done = (t: gsap.core.Animation) => new Promise<void>((res) => t.eventCallback("onComplete", () => res()));
/* True once this tab has arrived somewhere; React mounts effects twice in development. */
let entered = false;

function piece(layer: HTMLElement, css: Partial<CSSStyleDeclaration>, cls = "") {
  const el = document.createElement("i");
  if (cls) el.className = cls;
  Object.assign(el.style, css);
  layer.appendChild(el);
  return el;
}

/* Cover the screen in the way the destination asks for. Returns the timeline, so a first arrival can jump straight to its end. */
function cover(layer: HTMLElement, r: Route, at: At) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  layer.replaceChildren();
  gsap.set(layer, { opacity: 1, visibility: "visible" });
  const full = { left: "0", top: "0", width: "100%", height: "100%", background: r.color };
  const tl = gsap.timeline();

  switch (r.kind) {
    case "cols": {
      const cs = r.colors ?? [r.color];
      const els = cs.map((c, i) => piece(layer, { left: `${(i / cs.length) * 100}%`, top: "0", width: `calc(${100 / cs.length}% + 1px)`, height: "100%", background: c }));
      return tl.fromTo(els, { scaleY: 0, transformOrigin: "50% 100%" }, { scaleY: 1, duration: 0.7, ease: "expo.inOut", stagger: 0.045 });
    }
    case "bands": {
      const cs = r.colors ?? [r.color];
      const h = (H - NAV_H) / cs.length;
      const head = piece(layer, { left: "0", top: "0", width: "100%", height: `${NAV_H}px`, background: r.color });
      const els = cs.map((c, i) => piece(layer, { left: "0", top: `${NAV_H + i * h}px`, width: "100%", height: `${h + 1}px`, background: c }));
      tl.fromTo(head, { yPercent: -101 }, { yPercent: 0, duration: 0.5, ease: "expo.out" }, 0);
      return tl.fromTo(els, { xPercent: (i) => (i % 2 ? 101 : -101) }, { xPercent: 0, duration: 0.75, ease: "expo.inOut", stagger: 0.04 }, 0);
    }
    case "rows": {
      const n = 14;
      const h = H / n;
      const els = Array.from({ length: n }, (_, i) => piece(layer, { left: "0", top: `${i * h}px`, width: "100%", height: `${h + 1}px`, background: r.color, borderRight: `5px solid ${r.ink}` }));
      return tl.fromTo(els, { xPercent: -101 }, { xPercent: 0, duration: 0.5, ease: "power3.inOut", stagger: { each: 0.03, from: "random" } });
    }
    case "sheet": {
      const el = piece(layer, { left: "-5%", top: "0", width: "110%", height: "112%", background: r.color, boxShadow: "0 -30px 90px rgba(0,0,0,.45)" });
      return tl.fromTo(el, { yPercent: 105, rotate: 4 }, { yPercent: -5, rotate: 0, duration: 0.85, ease: "expo.inOut" });
    }
    case "feed": {
      const el = piece(layer, { left: "0", top: "-6%", width: "100%", height: "112%", background: r.color }, "tx__paper");
      return tl.fromTo(el, { yPercent: -105 }, { yPercent: 0, duration: 0.85, ease: "steps(11)" });
    }
    case "slash": {
      const el = piece(layer, { left: "-40%", top: "0", width: "180%", height: "100%", background: r.color });
      return tl.fromTo(el, { xPercent: -105, skewX: -18 }, { xPercent: 0, skewX: -18, duration: 0.75, ease: "expo.inOut" });
    }
    case "grid": {
      // Squares of drawing paper, filled in outwards from the click.
      const cols = W > 900 ? 10 : 5;
      const rows = Math.max(3, Math.round(H / (W / cols)));
      const els: HTMLElement[] = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          els.push(piece(layer, { left: `${(x / cols) * 100}%`, top: `${(y / rows) * 100}%`, width: `calc(${100 / cols}% + 1px)`, height: `calc(${100 / rows}% + 1px)`, background: r.color }));
        }
      }
      layer.dataset.grid = `${rows},${cols}`;
      const from = Math.min(rows - 1, Math.floor((at.y / H) * rows)) * cols + Math.min(cols - 1, Math.floor((at.x / W) * cols));
      return tl.fromTo(els, { scale: 0 }, { scale: 1, duration: 0.42, ease: "power3.out", stagger: { grid: [rows, cols], from, amount: 0.5 } });
    }
    case "equals": {
      // Two bars are drawn, an equals sign, and then they grow until they are the screen.
      const bars = [0, 1].map((i) => piece(layer, { left: "0", top: `${i * 50}%`, width: "100%", height: "50.2%", background: r.color }));
      tl.fromTo(bars, { scaleX: 0, scaleY: 0.14, transformOrigin: "0% 50%" }, { scaleX: 1, duration: 0.42, ease: "expo.out", stagger: 0.08 });
      return tl.to(bars, { scaleY: 1, duration: 0.42, ease: "expo.inOut" });
    }
    default: {
      // iris, and the first half of a letter: a circle opening from the click.
      const far = Math.hypot(Math.max(at.x, W - at.x), Math.max(at.y, H - at.y)) + 40;
      const el = piece(layer, full);
      return tl.fromTo(
        el,
        { clipPath: `circle(0px at ${at.x}px ${at.y}px)` },
        { clipPath: `circle(${far}px at ${at.x}px ${at.y}px)`, duration: r.kind === "letter" ? 0.6 : 0.8, ease: "power3.inOut" },
      );
    }
  }
}

/* Uncover the new page. */
async function reveal(layer: HTMLElement, canvas: HTMLCanvasElement, probe: HTMLElement, r: Route) {
  const els = Array.from(layer.children) as HTMLElement[];
  const W = window.innerWidth;
  const H = window.innerHeight;

  switch (r.kind) {
    case "cols":
      await done(gsap.fromTo(els, { transformOrigin: "50% 0%" }, { scaleY: 0, duration: 0.7, ease: "expo.inOut", stagger: 0.045 }));
      break;
    case "bands":
      await done(gsap.to(layer, { opacity: 0, duration: 0.45, ease: "power2.out" }));
      break;
    case "rows":
      await done(gsap.to(els, { scaleY: 0, duration: 0.45, ease: "power3.inOut", stagger: { each: 0.025, from: "center" } }));
      break;
    case "sheet":
      await done(gsap.to(els, { yPercent: -118, rotate: -3, duration: 0.85, ease: "expo.inOut" }));
      break;
    case "feed":
      await done(gsap.to(els, { yPercent: 105, duration: 0.8, ease: "steps(11)" }));
      break;
    case "slash":
      await done(gsap.to(els, { xPercent: 105, duration: 0.75, ease: "expo.inOut" }));
      break;
    case "grid": {
      const [rows, cols] = (layer.dataset.grid ?? "1,1").split(",").map(Number);
      await done(gsap.to(els, { scale: 0, duration: 0.4, ease: "power3.in", stagger: { grid: [rows, cols], from: "center", amount: 0.45 } }));
      break;
    }
    case "equals":
      // Back to an equals sign, which then leaves to the right.
      await done(gsap.to(els, { scaleY: 0.14, duration: 0.4, ease: "expo.inOut" }));
      gsap.set(els, { transformOrigin: "100% 50%" });
      await done(gsap.to(els, { scaleX: 0, duration: 0.4, ease: "expo.in", stagger: 0.07 }));
      break;
    case "letter": {
      // The colour stays, and the client's initial is cut out of it in their own typeface. Then you go through.
      probe.className = `tx__probe w--${r.id} wf`;
      const g = new Gate(canvas, faceOf(probe), { letter: r.initial ?? "", color: r.color, stroke: r.ink, fitH: 0.62, fitW: 0.7 });
      canvas.style.display = "block";
      await g.load();
      g.draw(0);
      layer.replaceChildren();
      const s = { p: 0 };
      await done(gsap.to(s, { p: 1, duration: 1.3, delay: 0.16, ease: "power1.in", onUpdate: () => g.draw(s.p) }));
      canvas.style.display = "none";
      break;
    }
    default: {
      const R = Math.hypot(W, H) / 2 + 40;
      await done(
        gsap.fromTo(els, { clipPath: `circle(${R}px at ${W / 2}px ${H / 2}px)` }, { clipPath: `circle(0px at ${W / 2}px ${H / 2}px)`, duration: 0.8, ease: "power3.inOut" }),
      );
    }
  }
  layer.replaceChildren();
  gsap.set(layer, { visibility: "hidden", opacity: 1 });
}

const LINKS = pages.filter((p) => p.href !== "/" && p.href !== "/contact");

export default function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePath();
  const [open, setOpen] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const busy = useRef(false);
  const arrived = useRef<(() => void) | null>(null);
  const unbind = useRef<(() => void)[]>([]);
  const drifting = useRef(new Set<HTMLElement>());

  /* Wire up whatever the page that just mounted contains: things that rise in, drift, or pull towards the pointer. */
  const bind = useCallback(() => {
    unbind.current.forEach((f) => f());
    unbind.current = [];
    drifting.current.clear();

    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          en.target.classList.add("in");
          io.unobserve(en.target);
        }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    document.querySelectorAll("[data-reveal]:not(.in)").forEach((el) => io.observe(el));
    unbind.current.push(() => io.disconnect());

    if (!reduced()) {
      const pio = new IntersectionObserver(
        (entries) =>
          entries.forEach((en) => {
            const el = en.target.querySelector<HTMLElement>(":scope > [data-speed]");
            if (!el) return;
            if (en.isIntersecting) drifting.current.add(el);
            else drifting.current.delete(el);
          }),
        { rootMargin: "25% 0px" },
      );
      document.querySelectorAll<HTMLElement>("[data-speed]").forEach((el) => el.parentElement && pio.observe(el.parentElement));
      unbind.current.push(() => pio.disconnect());

      if (finePointer()) {
        document.querySelectorAll<HTMLElement>("[data-magnetic]").forEach((el) => {
          const move = (e: PointerEvent) => {
            const r = el.getBoundingClientRect();
            gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.28, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.5, ease: "power3.out" });
          };
          const leave = () => gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: "elastic.out(1, 0.45)" });
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerleave", leave);
          unbind.current.push(() => {
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerleave", leave);
          });
        });
      }
    }
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }, []);

  const go = useCallback<Go>(
    (href, at) => {
      const url = new URL(href, window.location.href);
      const hash = url.hash.slice(1);
      setOpen(false);
      if (clean(url.pathname) === clean(window.location.pathname)) {
        if (hash) scrollToId(hash);
        else scrollToY(0, 1.2);
        return;
      }
      if (busy.current) return;
      const target = url.pathname + url.search;
      const el = layer.current;
      if (reduced() || !el || !canvas.current || !probe.current) {
        router.push(target + url.hash);
        return;
      }
      busy.current = true;
      const r = routeFor(url.pathname);
      const from = at ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };

      (async () => {
        getLenis()?.stop();
        document.documentElement.classList.add("is-traveling");
        await done(cover(el, r, from));
        const landed = new Promise<void>((res) => {
          arrived.current = res;
          window.setTimeout(res, 15000);
        });
        router.push(target);
        await landed;
        window.getSelection()?.removeAllRanges();
        window.scrollTo(0, 0);
        getLenis()?.scrollTo(0, { immediate: true, force: true });
        await frames(2);
        bind();
        await reveal(el, canvas.current!, probe.current!, r);
        document.documentElement.classList.remove("is-traveling");
        getLenis()?.start();
        busy.current = false;
        if (hash) scrollToId(hash);
      })();
    },
    [router, bind],
  );

  /* A new page is on screen. Either a curtain is waiting for it, or this is the first load or the back button. */
  useEffect(() => {
    if (arrived.current) {
      const res = arrived.current;
      arrived.current = null;
      res();
      return;
    }
    if (store.get().ready) {
      bind();
      return;
    }
    const un = store.subscribe(() => {
      if (!store.get().ready) return;
      un();
      bind();
    });
    return un;
  }, [pathname, bind]);

  /* Smooth scrolling, and the drift of anything marked data-speed. */
  useEffect(() => {
    if (reduced()) return;
    const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, touchMultiplier: 1.4 });
    setLenis(lenis);
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    const drift = () => {
      const mid = window.innerHeight / 2;
      drifting.current.forEach((el) => {
        const box = el.parentElement!.getBoundingClientRect();
        const y = (box.top + box.height / 2 - mid) * Number(el.dataset.speed);
        el.style.transform = `translate3d(0,${y.toFixed(1)}px,0) scale(${el.dataset.scale ?? 1})`;
      });
    };
    gsap.ticker.add(tick);
    gsap.ticker.add(drift);
    gsap.ticker.lagSmoothing(0);
    if (!store.get().ready) lenis.stop();
    const unsub = store.subscribe(() => {
      if (store.get().ready && !busy.current) lenis.start();
    });
    const refresh = () => ScrollTrigger.refresh();
    document.fonts?.ready.then(refresh).catch(() => {});
    window.addEventListener("load", refresh);
    return () => {
      unsub();
      window.removeEventListener("load", refresh);
      gsap.ticker.remove(tick);
      gsap.ticker.remove(drift);
      lenis.destroy();
      setLenis(null);
    };
  }, []);

  /*
    The counting loader plays once, the first time this tab opens the site. Every later arrival, a reload or a
    typed address included, gets only the page's own curtain: the screen starts covered and the page opens through it.
  */
  useEffect(() => {
    const root = document.documentElement;
    // React's development remount can drop the classes the boot script put on <html>; put them back.
    if (!root.classList.contains("motion") && !root.classList.contains("is-static")) root.classList.add(reduced() ? "is-static" : "motion");
    if (!seenBefore()) return;
    root.classList.add("seen");
    if (entered) return;
    entered = true;
    const ready = () => {
      document.documentElement.classList.add("is-ready");
      store.set({ ready: true });
    };
    const el = layer.current;
    if (reduced() || !el || !canvas.current || !probe.current) {
      ready();
      return;
    }
    const r = routeFor(window.location.pathname);
    busy.current = true;
    cover(el, r, { x: window.innerWidth / 2, y: window.innerHeight / 2 }).progress(1);
    (async () => {
      await (document.fonts?.ready ?? Promise.resolve()).catch(() => undefined);
      await frames(2);
      ready();
      await reveal(el, canvas.current!, probe.current!, r);
      busy.current = false;
      getLenis()?.start();
    })();
  }, []);

  /* Every ordinary link to another page of this site travels with that page's curtain. */
  useEffect(() => {
    const seen = new Set<string>();
    const local = (target: EventTarget | null) => {
      const a = (target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
      const url = new URL(a.href, window.location.href);
      // Files (the résumé, the feed) and the admin panel are not pages of this site: the browser opens them itself.
      if (url.origin !== window.location.origin || /\.[a-z0-9]{2,5}$/i.test(url.pathname) || /^\/(admin|api|unsubscribe)(\/|$)/.test(url.pathname)) return null;
      return url;
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const url = local(e.target);
      if (!url) return;
      e.preventDefault();
      go(url.pathname + url.search + url.hash, { x: e.clientX, y: e.clientY });
    };
    const onOver = (e: PointerEvent) => {
      const url = local(e.target);
      if (!url || seen.has(url.pathname)) return;
      seen.add(url.pathname);
      router.prefetch(url.pathname);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("click", onClick);
    document.addEventListener("pointerover", onOver, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("keydown", onKey);
    };
  }, [go, router]);

  const here = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <GoCtx.Provider value={go}>
      <Loader />
      <header className="nav">
        <a className="nav__brand" href="/" aria-label="Hitarth Desai, home">
          <span className="nav__name">Hitarth Desai</span>
          <span className="nav__role mono">AI systems engineer</span>
        </a>
        <nav className="nav__links mono" aria-label="Pages">
          {LINKS.map((p) => (
            <a key={p.href} href={p.href} aria-current={here(p.href) ? "page" : undefined}>
              {p.label}
            </a>
          ))}
        </nav>
        <a className="nav__cta mono" href={pathname === "/contact" ? "/contact" : `/contact?from=${pathname}`} aria-label="Start a project">
          <span>Start a project</span>
          <i aria-hidden="true">Start →</i>
        </a>
        <button type="button" className="nav__menu mono" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
          {open ? "Close" : "Menu"}
        </button>
      </header>

      <div className={`menu${open ? " is-open" : ""}`} id="menu" aria-hidden={!open}>
        {pages.map((p, i) => (
          <a key={p.href} href={p.href} tabIndex={open ? 0 : -1} style={{ background: p.bg, color: p.ink }} aria-current={here(p.href) ? "page" : undefined}>
            <span className="mono">0{i + 1}</span>
            <b>{p.label}</b>
            <span className="mono">{p.kicker}</span>
          </a>
        ))}
      </div>

      {children}

      <div className="tx" ref={layer} aria-hidden="true" />
      <canvas className="tx__gate" ref={canvas} aria-hidden="true" />
      <span className="tx__probe" ref={probe} aria-hidden="true" />
      <Cursor />
    </GoCtx.Provider>
  );
}
