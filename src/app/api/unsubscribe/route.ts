import { readUnsubscribeToken } from "@/lib/engine/tokens";
import { suppress } from "@/lib/engine/store";

/** One-click unsubscribe (RFC 8058): mail clients POST here from the List-Unsubscribe header. */
export async function POST(request: Request) {
  const email = readUnsubscribeToken(new URL(request.url).searchParams.get("t"));
  if (!email) return new Response("This unsubscribe link isn't valid.", { status: 400 });
  await suppress(email, "unsubscribed");
  return new Response("You're unsubscribed. You won't get any more emails from Hitarth Desai.", {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
