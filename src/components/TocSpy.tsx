"use client";

import { useEffect } from "react";

/**
 * Marks the section being read in a post's table of contents (aria-current on its link, in both the
 * side rail and the phone's fold-out list), and folds the phone list away once a link in it is used.
 * Renders nothing: the lists are plain server-rendered links that work without it.
 */
export function TocSpy() {
  useEffect(() => {
    const links = [...document.querySelectorAll<HTMLAnchorElement>(".post-toc a[href^='#'], .post-toc-m a[href^='#']")];
    const ids = [...new Set(links.map((a) => decodeURIComponent(a.hash.slice(1))))];
    const heads = ids.map((id) => document.getElementById(id)).filter((h): h is HTMLElement => !!h);
    if (!heads.length) return;
    let active = "";
    let queued = false;
    const mark = () => {
      queued = false;
      // The last heading that has passed a line a third of the way down the screen.
      const line = innerHeight * 0.34;
      let now = "";
      for (const h of heads) {
        if (h.getBoundingClientRect().top <= line) now = h.id;
        else break;
      }
      if (now === active) return;
      active = now;
      for (const a of links) {
        if (decodeURIComponent(a.hash.slice(1)) === now) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      }
    };
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(mark);
    };
    const fold = document.querySelector<HTMLDetailsElement>(".post-toc-m");
    const onPick = (e: Event) => {
      if ((e.target as Element | null)?.closest("a")) fold?.removeAttribute("open");
    };
    fold?.addEventListener("click", onPick);
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    mark();
    return () => {
      fold?.removeEventListener("click", onPick);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, []);
  return null;
}
