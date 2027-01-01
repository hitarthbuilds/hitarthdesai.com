"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { PROFILE } from "@/content/profile";
import { track, type EventParams } from "@/lib/analytics";

/**
 * GA4 events for the whole site, without touching individual components. Page views come from the
 * Google tag itself; this adds:
 *
 * - contact_click    LinkedIn profile, email, phone or booking links  {method, link_location}
 * - resume_download  any résumé/CV file link (none on the site yet)    {file_name, link_location}
 * - social_click     GitHub, X, Hugging Face, PyPI profiles            {network, link_location}
 * - outbound_click   every other external link                         {link_domain, link_url, link_text, link_location}
 * - select_content   opening a client build or a post                  {content_type, content_id, link_location}
 * - nav_click        in-site links and section jumps                   {destination, link_text, link_location}
 * - menu_open        the header menu                                   {link_location}
 * - ui_click         any other button (ink portrait, filters, steps)   {control, link_location}
 * - section_view     each home section reached, once per visit         {section}
 * - generate_lead    the enquiry form was sent (EnquiryForm)           {method, content_id}
 * - quote_built      a quote was copied or sent from the price builder {base, total_usd}
 * - read_progress    25/50/75/100 % of a post or client page seen      {content_type, content_id, percent}
 * - page_not_found   a 404 page                                        {page_path, referrer}
 *
 * An element with data-track="event_name" overrides all of this; data-track-* attributes become
 * its parameters (data-track-file-name → file_name).
 */
export function Tracking() {
  const pathname = usePathname();

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.type === "auxclick" && e.button !== 1) return;
      try {
        const target = e.target instanceof Element ? e.target : null;
        if (!target) return;
        const explicit = target.closest<HTMLElement>("[data-track]");
        if (explicit) return trackExplicit(explicit);
        const link = target.closest<HTMLAnchorElement>("a[href]");
        if (link) return trackLink(link);
        const button = target.closest<HTMLButtonElement>("button");
        if (button) trackButton(button);
      } catch {
        // Analytics must never break a click.
      }
    };
    // Capture phase, so handlers that call preventDefault (the menu's smooth jumps) are still seen.
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    };
  }, []);

  // Home sections: fire once each as the section crosses the middle of the viewport.
  useEffect(() => {
    if (pathname !== "/") return;
    const sections = [...document.querySelectorAll<HTMLElement>("main section, main nav[id], main footer[id]")].filter(
      (el) => !el.parentElement?.closest("section") && (el.id || el.classList[0]),
    );
    const seen = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const name = entry.target.id || entry.target.classList[0];
          io.unobserve(entry.target);
          if (seen.has(name)) continue;
          seen.add(name);
          track("section_view", { section: name });
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    sections.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname]);

  // Posts and case studies: how much of the page has been on screen.
  useEffect(() => {
    const match = pathname.match(/^\/(blog|work)\/([^/]+)\/?$/);
    const main = document.querySelector<HTMLElement>("main");
    if (!match || !main || main.hasAttribute("data-not-found")) return;
    const base = { content_type: match[1] === "blog" ? "post" : "project", content_id: match[2] };
    const marks = [25, 50, 75, 100];
    let next = 0;
    let frame = 0;
    const check = () => {
      frame = 0;
      const box = main.getBoundingClientRect();
      const seen = ((innerHeight - box.top) / box.height) * 100;
      while (next < marks.length && seen >= marks[next] - 0.5) track("read_progress", { ...base, percent: marks[next++] });
      if (next >= marks.length) removeEventListener("scroll", onScroll);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    addEventListener("scroll", onScroll, { passive: true });
    const first = setTimeout(check, 1000);
    return () => {
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      clearTimeout(first);
    };
  }, [pathname]);

  useEffect(() => {
    if (document.querySelector("[data-not-found]")) {
      track("page_not_found", { page_path: location.pathname + location.search, referrer: document.referrer });
    }
  }, [pathname]);

  return null;
}

const normalise = (url: string) => url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");
const PROFILES = new Set([PROFILE.linkedin, ...PROFILE.sameAs].map(normalise));
const NETWORKS: Record<string, string> = {
  "github.com": "github",
  "x.com": "x",
  "twitter.com": "x",
  "huggingface.co": "huggingface",
  "pypi.org": "pypi",
};

function trackExplicit(el: HTMLElement) {
  const params: EventParams = { link_location: areaOf(el) };
  for (const [key, value] of Object.entries(el.dataset)) {
    if (key.startsWith("track") && key !== "track") {
      params[key.slice(5).replace(/[A-Z]/g, (c, i: number) => (i ? "_" : "") + c.toLowerCase())] = value;
    }
  }
  track(el.dataset.track!, params);
}

function trackLink(a: HTMLAnchorElement) {
  const where = areaOf(a);
  const text = labelOf(a);
  const url = new URL(a.href, location.href);

  if (url.protocol === "mailto:") return track("contact_click", { method: "email", link_location: where });
  if (url.protocol === "tel:") return track("contact_click", { method: "phone", link_location: where });

  const file = decodeURIComponent(url.pathname.split("/").pop() ?? "");
  if (/r[eé]sum[eé]|\bcv\b/i.test(`${file} ${text}`) && (/\.pdf$/i.test(file) || a.hasAttribute("download"))) {
    return track("resume_download", { file_name: file, link_location: where });
  }

  if (url.origin !== location.origin) {
    const host = url.hostname.replace(/^www\./, "");
    const isProfile = PROFILES.has(normalise(url.href));
    if (/(^|\.)linkedin\.com$/.test(host) && isProfile) return track("contact_click", { method: "linkedin", link_location: where });
    if (/(^|\.)(calendly\.com|cal\.com)$/.test(host)) return track("contact_click", { method: "booking", link_location: where });
    if (isProfile) return track("social_click", { network: NETWORKS[host] ?? host, link_location: where });
    return track("outbound_click", { link_domain: host, link_url: url.href, link_text: text, link_location: where });
  }

  const content = url.pathname.match(/^\/(work|blog)\/([^/]+)\/?$/);
  if (content) {
    return track("select_content", { content_type: content[1] === "blog" ? "post" : "project", content_id: content[2], link_location: where });
  }
  const destination = url.pathname === location.pathname && url.hash ? url.hash : url.pathname + url.hash;
  track("nav_click", { destination, link_text: text, link_location: where });
}

function trackButton(button: HTMLButtonElement) {
  const where = areaOf(button);
  if (button.classList.contains("nav__menu")) return track("menu_open", { link_location: where });
  track("ui_click", { control: labelOf(button) || button.className.split(" ")[0], link_location: where });
}

/** Where on the page a click happened: the menu, the bar, the enquiry form, the door to the next page, or a block of the page. */
function areaOf(el: Element): string {
  if (el.closest("#menu")) return "menu";
  if (el.closest(".nav")) return "header";
  if (el.closest(".ct-form")) return "enquiry_form";
  if (el.closest(".door")) return "next_page";
  if (el.closest(".foot")) return "footer";
  const section = el.closest("section[id], nav[id]");
  if (section) return section.id;
  if (el.closest("article")) return "article";
  const block = el.closest("section, nav, footer, header, aside, main");
  return block?.classList[0] ?? block?.tagName.toLowerCase() ?? "page";
}

/**
 * Visible label of a link or button, skipping aria-hidden copies (the rolling hover labels) and
 * superscript counts (the work filters' "05").
 */
function labelOf(el: Element): string {
  const aria = el.getAttribute("aria-label");
  if (aria) return aria.trim();
  let text = "";
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) text += node.textContent;
    else if (node instanceof Element && node.getAttribute("aria-hidden") !== "true" && !/^(SUP|SUB)$/.test(node.tagName)) {
      node.childNodes.forEach(walk);
    }
  };
  el.childNodes.forEach(walk);
  return text.replace(/\s+/g, " ").trim();
}
