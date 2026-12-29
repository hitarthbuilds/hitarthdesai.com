import "server-only";
import { acquireLock, q, releaseLock, startRun } from "./db";
import { AIUnavailable, aiProvider, draftLead, findContact, type AIProvider } from "./ai";
import { FREE_MAIL, pageMentions, rankEmail, sameDomain, scrapeSiteEmails } from "./enrich";
import { fingerprint, getHealth, reportHealth, signInProblem, stillRefused } from "./health";
import { scanInbox } from "./inbox";
import { updateRanking } from "./ranker";
import { mailKey, mailboxes, primaryMailbox, sendEmail } from "./mailer";
import { getSettings, getState, setState, type Settings } from "./settings";
import { SOURCES, SOURCE_NAMES } from "./sources";
import { cancelScheduled, isSuppressed, queueLead, saveDrafts, setLeadStatus, suppress, type Email, type Lead } from "./store";
import { checkLeadEmail } from "./verify";
import { cleanCompany, domainOf, extractEmails, isCompanyDomain, looksExcluded, type RawLead } from "./text";

/**
 * One engine run, every 15 minutes (GitHub Actions calls /api/engine/tick). In order: read the
 * inbox for replies and bounces, send whatever is due, look for new job posts twice a day, then
 * score and draft new leads with the AI (see ai.ts) until the time budget runs out, and queue the
 * good ones.
 */
const DISCOVER_EVERY_MS = 12 * 3_600_000;
const MAX_POST_AGE_DAYS = 30;

type Options = { discover?: boolean; send?: boolean; budgetMs?: number };

export async function runEngine(options: Options = {}) {
  if (!(await acquireLock("engine", 295))) return "Skipped: another run is still going.";
  const finish = await startRun(options.discover ? "manual" : "tick");
  const started = Date.now();
  const budget = options.budgetMs ?? 230_000;
  const left = () => budget - (Date.now() - started);
  // Each step reports in a plain sentence, or "" when there's nothing worth showing on the dashboard.
  const log: string[] = [];
  const problems: string[] = [];
  const step = async (what: string, fn: () => Promise<string>) => {
    try {
      log.push(await fn());
    } catch (error) {
      problems.push(`Couldn’t ${what}: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  try {
    const settings = await getSettings();
    await step("check the inbox", scanInbox);
    if (options.send !== false) await step("send emails", () => sendDue(settings));
    const last = await getState<number>("discovered_at");
    // "Run now" may search again after 2 hours; Remotive asks for no more than four calls a day.
    if (!last || Date.now() - last > (options.discover ? 2 * 3_600_000 : DISCOVER_EVERY_MS)) await step("look for new job posts", () => discover(settings));
    let ranked = false;
    await step("rank job posts", async () => {
      ranked = await updateRanking(settings.minScore);
      return "";
    });
    await step("check job posts", () => qualify(settings, left, ranked));
    if (settings.autoQueue) await step("line up emails", queueReady);
    const summary = log.filter(Boolean).join(" ");
    await finish(summary, problems.length ? problems.join(" ") : undefined);
    return [summary, ...problems].filter(Boolean).join(" ");
  } catch (error) {
    await finish(log.filter(Boolean).join(" "), error);
    throw error;
  } finally {
    await releaseLock("engine");
  }
}

// ── Discover ────────────────────────────────────────────────────────────────

async function discover(settings: Settings) {
  const counts: string[] = [];
  const down: string[] = [];
  let total = 0;
  const cutoff = Date.now() - MAX_POST_AGE_DAYS * 86_400_000;
  for (const [key, fetchSource] of Object.entries(SOURCES)) {
    const name = SOURCE_NAMES[key as RawLead["source"]];
    let raw: RawLead[];
    try {
      raw = await fetchSource(settings.keywords);
    } catch {
      down.push(name);
      continue;
    }
    const rows = raw
      .filter((lead) => !lead.postedAt || Number.isNaN(lead.postedAt.getTime()) || lead.postedAt.getTime() > cutoff)
      .map((lead) => {
        const host = domainOf(lead.companyUrl);
        const domain = isCompanyDomain(host) ? host : null;
        const excluded = looksExcluded({ location: lead.location, domain }, settings.excludeCountries);
        return {
          source: lead.source,
          source_id: lead.sourceId,
          company: (cleanCompany(lead.company) || lead.company).slice(0, 200),
          role: lead.role?.slice(0, 300) ?? null,
          location: lead.location?.slice(0, 300) ?? null,
          url: lead.url ?? null,
          company_url: domain ? lead.companyUrl : null,
          domain,
          description: lead.description,
          found_emails: extractEmails(lead.description),
          status: excluded ? "filtered" : "new",
          reason: excluded ? `Looks based in ${settings.excludeCountries.join(" or ")}.` : null,
          posted_at: lead.postedAt && !Number.isNaN(lead.postedAt.getTime()) ? lead.postedAt.toISOString() : null,
        };
      });
    let added = 0;
    for (let i = 0; i < rows.length; i += 40) {
      const inserted = await q(
        `insert into leads (source, source_id, company, role, location, url, company_url, domain, description, found_emails, status, reason, posted_at)
         select source, source_id, company, role, location, url, company_url, domain, description,
                coalesce(array(select jsonb_array_elements_text(found_emails)), '{}'), status, reason, posted_at
         from jsonb_to_recordset($1::jsonb) as x(source text, source_id text, company text, role text, location text, url text,
              company_url text, domain text, description text, found_emails jsonb, status text, reason text, posted_at timestamptz)
         on conflict (source, source_id) do nothing
         returning id`,
        [JSON.stringify(rows.slice(i, i + 40))],
      );
      added += inserted.length;
    }
    total += added;
    if (added) counts.push(`${added} on ${name}`);
  }
  await setState("discovered_at", Date.now());
  const note = down.length ? ` (${down.join(" and ")} didn’t respond)` : "";
  return total ? `Found ${total} new job post${total === 1 ? "" : "s"}: ${counts.join(", ")}${note}.` : `Checked the job boards; nothing new${note}.`;
}

// ── Score and draft ─────────────────────────────────────────────────────────

async function qualify(settings: Settings, left: () => number, ranked: boolean) {
  const [{ today }] = await q<{ today: number }>(`select count(*)::int as today from leads where qualified_at > now() - interval '24 hours'`);
  const allowance = Math.min(12, settings.draftsPerDay - today);
  if (allowance <= 0) return "";
  // One post per company per run; the others become duplicates once the first is scored. The most
  // promising go first: Hacker News posts (mostly startups), posts that give an address, and posts
  // open to freelancers or contractors. Once the ranking model has proved itself it decides instead,
  // still favouring those two. One run in five keeps the fixed order, so the model also gets to see
  // posts it would have passed over.
  const byModel = ranked && Math.random() > 0.2;
  const leads = await q<Lead>(
    `select * from (select distinct on (lower(company)) * from leads where status = 'new' order by lower(company), posted_at desc nulls last) t
     order by (case when $2 then coalesce(match, 0)
                 * (case when cardinality(found_emails) > 0 then 1.4 else 1 end)
                 * (case when description ~* '(freelanc|contractor|contract (role|basis|position|work)|agency|agencies)' then 1.3 else 1 end) end) desc nulls last,
              (case when source = 'hn' then 2 else 0 end)
            + (case when cardinality(found_emails) > 0 then 2 else 0 end)
            + (case when company_url is not null then 1 else 0 end)
            + (case when description ~* '(freelanc|contractor|contract (role|basis|position|work)|agency|agencies)' then 1 else 0 end) desc,
            posted_at desc nulls last, id desc
     limit $1`,
    [allowance, byModel],
  );
  if (!leads.length) return "";

  // A Claude key that was refused recently isn't retried on every run; the free AI fills in.
  let provider: AIProvider = aiProvider();
  const claudeKey = fingerprint(process.env.ANTHROPIC_API_KEY?.replace(/\s+/g, "") ?? "");
  if (provider === "claude" && (await stillRefused("ai", claudeKey))) provider = "free";

  let scored = 0;
  const good: string[] = [];
  let stopped: AIUnavailable | null = null;
  const queue = [...leads];
  while (queue.length && !stopped) {
    // Claude takes three at a time; the free AI answers once every 45 seconds, so one at a time with
    // room for the wait. Either way a run stays well inside the function's time limit.
    const free = provider === "free";
    if (left() < (free ? 115_000 : 60_000)) break;
    const batch = queue.splice(0, free ? 1 : 3);
    const results = await Promise.allSettled(batch.map((lead) => qualifyOne(settings, lead, provider)));
    const again: Lead[] = [];
    for (const [j, result] of results.entries()) {
      if (result.status === "fulfilled") {
        scored++;
        if (result.value) good.push(result.value);
        continue;
      }
      const error = result.reason;
      if (!(error instanceof AIUnavailable)) {
        await setLeadStatus(batch[j].id, "error", `Checking failed: ${String(error?.message ?? error).slice(0, 300)}`);
      } else if (error.persistent && provider === "claude") {
        // Claude refused the key: note it for the dashboard and go on with the free AI.
        await reportHealth("ai", false, error.message, { link: error.link, key: claudeKey });
        provider = "free";
        again.push(batch[j]);
      } else {
        // Busy or down: the lead stays unchecked and is picked up again next run.
        stopped = error;
      }
    }
    queue.unshift(...again);
  }

  if (scored && provider === aiProvider()) await reportHealth("ai", true);
  if (!scored && stopped) {
    // A busy spell is normal; only say so on the dashboard once nothing has worked for two hours.
    const health = await getHealth("ai");
    if (!health || (health.ok && Date.now() - health.at > 2 * 3_600_000)) await reportHealth("ai", false, stopped.message);
  }
  if (!scored) return "";
  return `Read ${scored} job post${scored === 1 ? "" : "s"}. ${good.length ? `New good fit${good.length === 1 ? "" : "s"}: ${good.join(", ")}.` : "No new good fits with a working address."}`;
}

/**
 * Scores and drafts one lead. Returns "Company (score)" when it ended up a good fit with a working
 * address and drafts, else null.
 */
async function qualifyOne(settings: Settings, lead: Lead, provider: AIProvider): Promise<string | null> {
  const duplicate = await q(
    `select 1 from leads where id <> $1 and lower(company) = lower($2) and status not in ('new', 'filtered', 'error') limit 1`,
    [lead.id, lead.company],
  );
  if (duplicate.length) {
    await setLeadStatus(lead.id, "duplicate", "Already have a lead for this company.");
    return null;
  }

  const site = await scrapeSiteEmails(lead.company_url);
  const candidates = [...new Set([...lead.found_emails, ...site])];
  const draft = await draftLead(
    settings,
    {
    source: SOURCE_NAMES[lead.source as RawLead["source"]] ?? lead.source,
    company: lead.company,
    role: lead.role,
    location: lead.location,
    url: lead.url,
    companyUrl: lead.company_url,
    description: lead.description,
    candidates,
    },
    provider,
  );
  await q(`update leads set qualified_at = now(), found_emails = $2 where id = $1`, [lead.id, candidates]);
  if (!draft) {
    const why = provider === "claude" ? "Claude declined to score this post." : "The AI’s answer came back garbled.";
    await setLeadStatus(lead.id, "error", `${why} Press “Check again” to retry.`);
    return null;
  }

  const score = Math.max(0, Math.min(100, Math.round(draft.fit_score)));
  await q(`update leads set score = $2, country = $3, contact_name = $4, reason = $5, updated_at = now() where id = $1`, [
    lead.id,
    score,
    draft.company_country,
    draft.contact_name,
    draft.fit_reason,
  ]);
  if (draft.based_in_excluded_country) {
    await setLeadStatus(lead.id, "filtered", `Based in ${draft.company_country}. ${draft.fit_reason}`);
    return null;
  }
  if (draft.is_recruiter_or_agency) {
    await setLeadStatus(lead.id, "filtered", `Recruiter or agency. ${draft.fit_reason}`);
    return null;
  }
  if (score < settings.minScore || !draft.subject || !draft.body) {
    await setLeadStatus(lead.id, "low_fit");
    return null;
  }

  // The address: the AI's pick from the candidates, else (with Claude) a web search within the daily allowance.
  let email = candidates.find((c) => c.toLowerCase() === draft.contact_email?.toLowerCase()) ?? null;
  let domain = lead.domain;
  if (!email && provider === "claude") {
    const found = await lookUpContact(settings, lead);
    if (found) ({ email, domain } = found);
  }
  if (email && !domain && !FREE_MAIL.test(email)) domain = email.split("@")[1];
  await q(`update leads set contact_email = $2, domain = $3, email_check = null, email_check_note = null, email_checked_at = null where id = $1`, [
    lead.id,
    email,
    domain,
  ]);

  await saveDrafts(lead.id, email ?? "", draft.subject, [draft.body, draft.followup_1, draft.followup_2].slice(0, 1 + settings.followUpDays.length));
  if (!email) {
    await setLeadStatus(lead.id, "no_contact");
    return null;
  }
  if (await isSuppressed(email)) {
    await setLeadStatus(lead.id, "suppressed", "Address is on the do-not-contact list.");
    return null;
  }
  // Only an address whose domain really receives email gets used.
  const check = await checkLeadEmail(lead.id, email);
  if (check.state === "bad") {
    await setLeadStatus(lead.id, "bad_email");
    return null;
  }
  await setLeadStatus(lead.id, "ready");
  return `${lead.company} (${score})`;
}

/** Claude web search for a published address, checked against the page it says it came from. */
async function lookUpContact(settings: Settings, lead: Lead) {
  const [{ today }] = await q<{ today: number }>(`select count(*)::int as today from leads where looked_up_at > now() - interval '24 hours'`);
  if (today >= settings.webLookupsPerDay) return null;
  await q(`update leads set looked_up_at = now() where id = $1`, [lead.id]);
  const result = await findContact({
    company: lead.company,
    role: lead.role,
    url: lead.url,
    companyUrl: lead.company_url,
    description: lead.description,
  });
  if (!result?.email || result.confidence === "low") return null;
  const email = result.email.trim().toLowerCase();
  const domain = domainOf(result.website) ?? lead.domain;
  if (!domain || !isCompanyDomain(domain) || !sameDomain(email, domain)) return null;
  if (!(await pageMentions(result.source_url, email))) return null;
  if (rankEmail(email) >= 3) return null;
  await q(`update leads set company_url = coalesce(company_url, $2) where id = $1`, [lead.id, result.website]);
  return { email, domain };
}

// ── Queue ───────────────────────────────────────────────────────────────────

async function queueReady() {
  const leads = await q<{ id: string }>(`select id from leads l where status = 'ready' order by ${WANTS_OUTSIDE_HELP} desc, match desc nulls last, score desc nulls last, id limit 50`);
  let queued = 0;
  for (const lead of leads) if (!(await queueLead(lead.id))) queued++;
  return queued ? `Lined up ${queued} compan${queued === 1 ? "y" : "ies"} to email.` : "";
}

// ── Send ────────────────────────────────────────────────────────────────────

export function inSendingWindow(settings: Settings, now = new Date()) {
  const day = now.getUTCDay();
  if (settings.weekdaysOnly && (day === 0 || day === 6)) return false;
  const hour = now.getUTCHours();
  const { windowStartUtc: start, windowEndUtc: end } = settings;
  return start <= end ? hour >= start && hour < end : hour >= start || hour < end;
}

export async function sentInLastDay() {
  const [{ n }] = await q<{ n: number }>(`select count(*)::int as n from emails where status = 'sent' and sent_at > now() - interval '24 hours'`);
  return n;
}

/** Posts that ask for outside help: these companies can pay for a project now. */
const WANTS_OUTSIDE_HELP = `(l.description ~* '(freelanc|contractor|contract (role|basis|position|work)|agency|agencies)')`;

/**
 * Most emails to send in 24 hours. A mailbox nobody has heard from lands in spam (or gets blocked)
 * if it starts at full speed, so the domain's own address begins at 5 a day and gains 5 each week.
 */
export async function dailyLimit(settings: Settings) {
  if (primaryMailbox()?.id !== "domain") return settings.dailyCap;
  const [{ days }] = await q<{ days: number | null }>(
    `select extract(epoch from now() - min(sent_at))::float8 / 86400 as days from emails where status = 'sent' and sent_from = 'domain'`,
  );
  return Math.min(settings.dailyCap, 5 + 5 * Math.floor((days ?? 0) / 7));
}

async function sendDue(settings: Settings) {
  const primary = primaryMailbox();
  if (settings.paused || !primary || !inSendingWindow(settings)) return "";
  if (await stillRefused(primary.id, mailKey(primary))) return "";
  const room = Math.min(settings.perRun, (await dailyLimit(settings)) - (await sentInLastDay()));
  if (room <= 0) return "";

  let sent = 0;
  for (let i = 0; i < room; i++) {
    const [email] = await q<Email>(
      `update emails set status = 'sending'
       where id = (
         select e.id from emails e join leads l on l.id = e.lead_id
         where e.status = 'scheduled' and e.send_after <= now() and l.status in ('queued', 'contacted')
         order by e.step desc, ${WANTS_OUTSIDE_HELP} desc, l.match desc nulls last, e.send_after
         limit 1 for update of e skip locked
       )
       returning *`,
    );
    if (!email) break;
    if (await isSuppressed(email.to_email)) {
      await q(`update emails set status = 'cancelled', error = 'Address is on the do-not-contact list' where id = $1`, [email.id]);
      await cancelScheduled(email.lead_id);
      continue;
    }
    // Checked again right before sending (reusing a check from the last week).
    const check = await checkLeadEmail(email.lead_id, email.to_email);
    if (check.state === "bad") {
      await q(`update emails set status = 'cancelled', error = $2 where id = $1`, [email.id, `Address doesn’t work: ${check.note}`]);
      await cancelScheduled(email.lead_id);
      await setLeadStatus(email.lead_id, "bad_email");
      continue;
    }
    if (check.state === "unknown") {
      await q(`update emails set status = 'scheduled' where id = $1`, [email.id]);
      break;
    }
    const [first] = email.step > 0 ? await q<Email>(`select * from emails where lead_id = $1 and step = 0`, [email.lead_id]) : [];
    // A follow-up has to come from the address they already heard from.
    const box = (first && mailboxes().find((b) => b.id === (first.sent_from ?? "gmail"))) || primary;
    try {
      if (i > 0) await new Promise((r) => setTimeout(r, 4_000 + Math.random() * 11_000));
      const messageId = await sendEmail(settings, {
        to: email.to_email,
        subject: first?.subject ?? email.subject,
        body: email.body,
        replyTo: first?.message_id ?? null,
      }, box);
      await q(`update emails set status = 'sent', sent_at = now(), message_id = $2, sent_from = $3, error = null where id = $1`, [email.id, messageId, box.id]);
      const delay = settings.followUpDays[email.step];
      const next = delay
        ? await q(
            `update emails set send_after = now() + make_interval(days => $3) + make_interval(mins => $4)
             where lead_id = $1 and step = $2 and status = 'scheduled' returning id`,
            [email.lead_id, email.step + 1, delay, Math.floor(Math.random() * 180)],
          )
        : [];
      await setLeadStatus(email.lead_id, next.length ? "contacted" : "done");
      if (!sent) await reportHealth(box.id, true);
      sent++;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const signIn = signInProblem(error, box);
      if (signIn) {
        // Not this email's fault: put it back for when the password is fixed.
        await q(`update emails set status = 'scheduled' where id = $1`, [email.id]);
        await reportHealth(box.id, false, signIn, { key: mailKey(box) });
        return `${sent ? `Sent ${sent} email${sent === 1 ? "" : "s"}, then stopped: ` : ""}${signIn}`;
      }
      await q(`update emails set status = 'failed', error = $2 where id = $1`, [email.id, message.slice(0, 1000)]);
      // A rejected recipient is as good as a bounce; anything else (quota, auth) stops this run.
      if (/\b55[0-3]\b.*(user|recipient|mailbox|address)/i.test(message)) {
        await suppress(email.to_email, "bounced");
        continue;
      }
      return `${sent ? `Sent ${sent} email${sent === 1 ? "" : "s"}, then` : "Tried to send, but"} ${box.label} refused: ${message.slice(0, 200)}`;
    }
  }
  return sent ? `Sent ${sent} email${sent === 1 ? "" : "s"}.` : "";
}
