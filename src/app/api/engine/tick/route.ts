import { createHash, timingSafeEqual } from "node:crypto";
import { runEngine } from "@/lib/engine/engine";

/**
 * Called every 15 minutes by .github/workflows/outreach.yml with `Authorization: Bearer CRON_SECRET`,
 * and about once an hour by Vercel cron (vercel.json: the free plan allows only daily jobs, so there
 * are 24 of them, one per hour). Vercel sends GET with the same header. Overlapping calls are
 * harmless: the engine holds a lock, so a second call returns straight away.
 */
export const maxDuration = 300;

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`));
}

export async function POST(request: Request) {
  if (!authorised(request)) return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json({ ok: true, summary: await runEngine() });
  } catch (error) {
    return Response.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}

export const GET = POST;
