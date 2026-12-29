import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { PROFILE } from "@/content/profile";
import { fingerprint } from "./health";
import type { Settings } from "./settings";
import { unsubscribeToken } from "./tokens";

/**
 * The mailboxes email goes out from. hitarth@hitarthdesai.com (on Zoho: MAIL_USER, MAIL_PASSWORD) is
 * used once its password is set; until then the Gmail account does it (GMAIL_USER,
 * GMAIL_APP_PASSWORD). Both take an app password. A follow-up always goes out from the mailbox that
 * sent the first email, and both inboxes are read for replies.
 */
export type Mailbox = {
  id: "domain" | "gmail";
  user: string;
  pass: string;
  smtp: string;
  imap: string;
  /** Names the mailbox in messages, and where to fix a refused password. */
  label: string;
  fix: string;
};

const compact = (value: string | undefined) => value?.replace(/\s+/g, "") ?? "";
const gmailUser = () => process.env.GMAIL_USER?.trim() ?? "";
/** The address on the site's own domain, whether or not its password has been set yet. */
export const domainAddress = () => process.env.MAIL_USER?.trim() ?? "";

/** Every mailbox that is set up, the one new emails go out from first. */
export function mailboxes(): Mailbox[] {
  const list: Mailbox[] = [];
  if (domainAddress() && compact(process.env.MAIL_PASSWORD)) {
    list.push({
      id: "domain",
      user: domainAddress(),
      pass: compact(process.env.MAIL_PASSWORD),
      smtp: process.env.MAIL_SMTP_HOST?.trim() || "smtppro.zoho.in",
      imap: process.env.MAIL_IMAP_HOST?.trim() || "imappro.zoho.in",
      label: "Zoho",
      fix: "Check that IMAP is on in Zoho Mail’s settings and that your Zoho plan includes IMAP and SMTP, then create a new app password at accounts.zoho.in and replace MAIL_PASSWORD in Vercel.",
    });
  }
  // A Google app password is 16 letters; anything else is a paste mistake, and repeated failed
  // sign-ins can get the account flagged, so it isn't tried.
  const pass = compact(process.env.GMAIL_APP_PASSWORD);
  if (gmailUser() && /^[a-z]{16}$/i.test(pass)) {
    list.push({
      id: "gmail",
      user: gmailUser(),
      pass,
      smtp: "smtp.gmail.com",
      imap: "imap.gmail.com",
      label: "Gmail",
      fix: "Create a new one at myaccount.google.com/apppasswords and replace GMAIL_APP_PASSWORD in Vercel.",
    });
  }
  return list;
}

/** The mailbox new emails go out from. */
export const primaryMailbox = (): Mailbox | null => mailboxes()[0] ?? null;
export const senderAddress = () => primaryMailbox()?.user ?? gmailUser();
export const hasMail = () => mailboxes().length > 0;

/** What's wrong with the mail settings, before ever signing in. */
export function mailSetupProblem() {
  if (hasMail()) return null;
  if (!gmailUser()) return "GMAIL_USER isn’t set in Vercel.";
  if (!compact(process.env.GMAIL_APP_PASSWORD)) return "GMAIL_APP_PASSWORD isn’t set in Vercel.";
  return "GMAIL_APP_PASSWORD in Vercel isn’t a Google app password (those are 16 letters, shown in four groups of four).";
}
/** Identifies a mailbox's current sign-in without storing it (see health.ts). */
export const mailKey = (box: Mailbox) => fingerprint(`${box.user}:${box.pass}`);

const transports = new Map<string, Transporter>();
function smtp(box: Mailbox) {
  let transport = transports.get(box.id);
  if (!transport) {
    transport = nodemailer.createTransport({
      host: box.smtp,
      port: 465,
      secure: true,
      auth: { user: box.user, pass: box.pass },
      connectionTimeout: 20_000,
      socketTimeout: 30_000,
    });
    transports.set(box.id, transport);
  }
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
export async function sendEmail(settings: Settings, email: Outgoing, box: Mailbox) {
  const from = box.user;
  const info = await smtp(box).sendMail({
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
  let failure: unknown = new Error("No mailbox is set up");
  for (const box of mailboxes()) {
    try {
      // Gmail is the inbox he reads, whichever mailbox sends it.
      await smtp(box).sendMail({ from: { name: "hitarthdesai.com", address: box.user }, to: gmailUser() || box.user, replyTo, subject, text });
      return;
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}
