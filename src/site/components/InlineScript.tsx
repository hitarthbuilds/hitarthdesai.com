"use client";

/*
  A script that has to run while the HTML is being parsed, before the first paint.
  It is real JavaScript in the server's HTML and inert text when React renders it again in the browser.
*/
export default function InlineScript({ html }: { html: string }) {
  return <script type={typeof window === "undefined" ? "text/javascript" : "text/plain"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />;
}
