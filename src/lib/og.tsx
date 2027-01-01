// Server-only: the shared 1200×630 social card for the site's pages, posts and client builds.
import fs from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

const font = (file: string) => fs.readFile(path.join(process.cwd(), "src/fonts", file));

type Card = {
  kicker: string;
  title: string;
  /** The line along the foot, right-hand side. */
  foot?: string;
  /** Ground, ink and accent. The default is the site's own black, bone and vermilion; a client build passes its palette. */
  bg?: string;
  ink?: string;
  acc?: string;
  /** A large initial set behind the title, for a client build. */
  initial?: string;
};

/** Black card: a vermilion kicker, a heavy title, and the name along the foot. */
export async function ogCard({ kicker, title, foot = "Websites · Software · AI systems", bg = "#0a0a0a", ink = "#f5f5f0", acc = "#ff4d1f", initial }: Card) {
  const [display, text, bold] = await Promise.all([font("display.woff"), font("text.woff"), font("text-bold.woff")]);
  const size = title.length > 70 ? 66 : title.length > 40 ? 84 : title.length > 18 ? 112 : 168;
  return new ImageResponse(
    (
      <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: bg, color: ink, padding: "60px 68px", fontFamily: "Text" }}>
        {initial ? (
          <div style={{ position: "absolute", right: 56, top: -78, display: "flex", fontFamily: "Display", fontSize: 600, lineHeight: 1, color: acc }}>{initial}</div>
        ) : (
          <div style={{ position: "absolute", right: 68, top: 56, width: 26, height: 26, borderRadius: 26, background: acc, display: "flex" }} />
        )}
        <div style={{ display: "flex", alignItems: "center", fontSize: 22, fontWeight: 700, letterSpacing: 3, textTransform: "uppercase" }}>
          <span style={{ background: acc, color: bg, padding: "8px 14px" }}>{kicker}</span>
        </div>
        <div style={{ display: "flex", fontFamily: "Display", fontSize: size, lineHeight: 0.92, letterSpacing: -3, maxWidth: initial ? 780 : 1060 }}>{title}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: `3px solid ${ink}`, paddingTop: 20, fontSize: 26 }}>
          <span style={{ fontWeight: 700 }}>Hitarth Desai</span>
          <span style={{ opacity: 0.72 }}>{foot}</span>
          <span style={{ opacity: 0.72 }}>hitarthdesai.com</span>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Display", data: display, weight: 700, style: "normal" },
        { name: "Text", data: text, weight: 400, style: "normal" },
        { name: "Text", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
