import { PROFILE } from "@/content/profile";
import { findLink } from "@/lib/links";

/** Sends a tagged link on to its page. An unknown code, or a database problem, goes to the home page. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const link = await findLink(code).catch((error) => {
    console.error("[go]", error);
    return null;
  });
  const url = new URL(link?.path ?? "/", PROFILE.url);
  if (link) {
    url.searchParams.set("utm_source", link.place);
    url.searchParams.set("utm_medium", link.medium);
    url.searchParams.set("utm_campaign", link.code);
  }
  return new Response(null, { status: 302, headers: { Location: url.href, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
