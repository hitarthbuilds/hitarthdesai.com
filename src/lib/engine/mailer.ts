import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { PROFILE } from "@/content/profile";
import { fingerprint } from "./health";
import type { Settings } from "./settings";
import { unsubscribeToken } from "./tokens";

/**
 * Sends from the Gmail account in GMAIL_USER over SMTP, signed in with a Google app password
 * (GMAIL_APP_PASSWORD). Gmail keeps a copy in Sent, so every email is also visible in the inbox.
 */
export const senderAddress = () => process.env.GMAIL_USER?.trim() ?? "";
export const gmailPassword = () => process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "") ?? "";

/**
 * What's wrong with the Gmail settings, before ever signing in. A Google app password is 16
 * letters; anything else is a paste mistake, and repeated failed sign-ins can get the account
 * flagged, so the engine doesn't try.
 */
export function gmailSetupProblem() {
  if (!senderAddress()) return "GMAIL_USER isn’t set in Vercel.";
  if (!gmailPassword()) return "GMAIL_APP_PASSWORD isn’t set in Vercel.";
  if (!/^[a-z]{16}$/i.test(gmailPassword()))
    return "GMAIL_APP_PASSWORD in Vercel isn’t a Google app password (those are 16 letters, shown in four groups of four).";
  return null;
}
export const hasGmail = () => !gmailSetupProblem();
/** Identifies the current Gmail sign-in without storing it (see health.ts). */
export const gmailKey = () => fingerprint(`${senderAddress()}:${gmailPassword()}`);

let transport: Transporter | null = null;
function smtp() {
  transport ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: senderAddress(), pass: gmailPassword() },
    connectionTimeout: 20_000,
    socketTimeout: 30_000,
  });
  return transport;
}

export const unsubscribeUrl = (email: string) => `${PROFILE.url}/unsubscribe?t=${unsubscribeToken(email)}`;
const oneClickUrl = (email: string) => `${PROFILE.url}/api/unsubscribe?t=${unsubscribeToken(email)}`;

/** The email exactly as it goes out: body, signature, then the opt-out line and postal address. */
export function composeText(settings: Settings, to: string, body: string) {
  const lines = [
    settings.signature.trim(),
    "",
    `If this isn't useful, reply "no thanks" or unsubscribe here and you won't hear from me again: ${unsubscribeUrl(to)}`,
  ];
  if (settings.postalAddress.trim()) lines.push(settings.postalAddress.trim());
  return `${body.trim()}\n\n${lines.join("\n")}`;
}

export type Outgoing = {
  to: string;
  subject: string;
  body: string;
  /** For follow-ups: the Message-ID of the first email, so they land in the same thread. */
  replyTo?: string | null;
};

/** Sends one plain-text email and returns its Message-ID. */
export async function sendEmail(settings: Settings, email: Outgoing) {
  const from = senderAddress();
  const info = await smtp().sendMail({
    from: { name: PROFILE.name, address: from },
    to: email.to,
    subject: email.replyTo && !/^re:/i.test(email.subject) ? `Re: ${email.subject}` : email.subject,
    text: composeText(settings, email.to, email.body),
    inReplyTo: email.replyTo ?? undefined,
    references: email.replyTo ?? undefined,
    headers: {
      "List-Unsubscribe": `<${oneClickUrl(email.to)}>, <mailto:${from}?subject=unsubscribe>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
  return info.messageId as string;
}

/** Tells Hitarth about a project enquiry from the site. Replying to it answers the person who wrote. */
export async function notifyOwner(subject: string, text: string, replyTo: string) {
  const to = senderAddress();
  await smtp().sendMail({ from: { name: "hitarthdesai.com", address: to }, to, replyTo, subject, text });
}
