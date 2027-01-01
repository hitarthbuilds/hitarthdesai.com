"use server";
import { headers } from "next/headers";
import { q } from "@/lib/engine/db";
import { hasGmail, notifyOwner } from "@/lib/engine/mailer";

export type EnquiryState = { sent: boolean; error: string; values: { name?: string; email?: string; message?: string; budget?: string } };

/** More than this in a day is spam, not clients. */
const DAILY_LIMIT = 60;

/** Saves a project enquiry for /admin and emails it to Hitarth. */
export async function sendEnquiry(_: EnquiryState, form: FormData): Promise<EnquiryState> {
  const text = (key: string, max: number) => {
    const value = form.get(key);
    return typeof value === "string" ? value.trim().slice(0, max) : "";
  };
  const line = (key: string, max: number) => text(key, max).replace(/\s+/g, " ");
  const values = { name: line("name", 100), email: line("email", 200), message: text("message", 4000), budget: line("budget", 120) };
  const fail = (error: string): EnquiryState => ({ sent: false, error, values });

  // Only bots fill in the hidden field; let them think it worked.
  if (text("company_fax", 10)) return { sent: true, error: "", values: {} };
  if (!values.name) return fail("Please add your name.");
  if (!/^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(values.email)) return fail("That email address doesn’t look right.");
  if (values.message.length < 10) return fail("Please say a little more about what you need.");

  const from = line("page", 200);
  // Where on the site they pressed the button: a page's path, or the label its button carries (plan:landing-page, service:saas, pitch).
  const page = /^\/[\w/-]*$/.test(from) || /^[a-z]+(:[\w,;=-]*)?$/.test(from) ? from.slice(0, 80) : null;
  const code = (await headers()).get("x-vercel-ip-country") ?? "";
  const country = /^[A-Z]{2}$/.test(code) ? (new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code) : null;

  try {
    const saved = await q(
      `insert into enquiries (name, email, message, budget, country, page)
       select $1, $2, $3, $4, $5, $6
       where (select count(*) from enquiries where created_at > now() - interval '1 day') < $7::int
       returning id`,
      [values.name, values.email, values.message, values.budget || null, country, page, DAILY_LIMIT],
    );
    if (!saved.length) return fail("The form is busy today. Please message me on LinkedIn instead.");
  } catch (error) {
    console.error("[enquiry]", error);
    return fail("Something went wrong and your message wasn’t sent. Please try again, or message me on LinkedIn.");
  }

  // It's saved and shows in /admin, so a mail problem mustn't look like a failure to the sender.
  if (hasGmail()) {
    try {
      const details = [`From: ${values.name} <${values.email}>`, country && `Country: ${country}`, values.budget && `Budget or timeline: ${values.budget}`, page && `Came from: ${page}`];
      await notifyOwner(
        `Project enquiry from ${values.name}${country ? ` (${country})` : ""}`,
        `${details.filter(Boolean).join("\n")}\n\n${values.message}\n\nReply to this email to answer them.`,
        values.email,
      );
    } catch (error) {
      console.error("[enquiry] notification failed", error);
    }
  }
  return { sent: true, error: "", values: {} };
}
