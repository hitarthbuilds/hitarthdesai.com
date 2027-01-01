"use server";
import { redirect } from "next/navigation";
import { readUnsubscribeToken } from "@/lib/engine/tokens";
import { suppress } from "@/lib/engine/store";

export async function unsubscribe(formData: FormData) {
  const token = String(formData.get("t") ?? "");
  const email = readUnsubscribeToken(token);
  if (!email) redirect("/unsubscribe");
  await suppress(email, "unsubscribed");
  redirect(`/unsubscribe?t=${encodeURIComponent(token)}&done=1`);
}
