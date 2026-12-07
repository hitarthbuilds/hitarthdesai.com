import { createHash, timingSafeEqual } from "node:crypto";
import { runEngine } from "@/lib/engine/engine";

/**
 * Called every 15 minutes by .github/workflows/outreach.yml with `Authorization: Bearer CRON_SECRET`.
 * GET works too, so a Vercel cron can call it as a backup.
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
