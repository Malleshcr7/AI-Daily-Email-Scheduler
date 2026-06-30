import { ImapFlow } from "imapflow";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { processInboundCommand } from "@/lib/inbound-handlers";
import {
  loadProcessedInboundIds,
  markInboundProcessed,
} from "@/lib/inbound-processed";
import { GeminiQuotaError } from "@/lib/gemini";
import { sendEmail } from "@/lib/email";
import { escapeHtml, wrapEmailHtml } from "@/lib/email-template";
import { parseReplyIntent, type ParsedReply } from "@/lib/gemini";

function normalizeId(id: string): string {
  return id.replace(/^<|>$/g, "").toLowerCase();
}

function asUids(result: false | number[] | undefined): number[] {
  return Array.isArray(result) ? result : [];
}

function messageIdsMatch(stored: string | null, incoming: string | null): boolean {
  if (!stored || !incoming) return false;
  return normalizeId(stored) === normalizeId(incoming);
}

function stripQuotedReply(body: string): string {
  const decoded = body.replace(/=\r?\n/g, "").replace(/=E2=80=AF/gi, " ");
  const lines = decoded.split(/\r?\n/);
  const cleaned: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (line.startsWith(">")) break;
    if (/^On .+ wrote:?$/i.test(t)) break;
    if (/^On \w{3},/i.test(t) && cleaned.length > 0) break;
    if (/^From:\s/.test(line) && cleaned.length > 0) break;
    cleaned.push(line);
  }
  return cleaned.join("\n").trim();
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function extractPlainText(source: string): string {
  const boundaryMatch = source.match(/boundary="?([^"\s;]+)"?/i);
  if (boundaryMatch) {
    const boundary = boundaryMatch[1];
    let plain = "";
    let html = "";
    for (const part of source.split(`--${boundary}`)) {
      if (/Content-Type:\s*text\/plain/i.test(part)) {
        const body = part.split(/\r?\n\r?\n/).slice(1).join("\n\n");
        plain = stripQuotedReply(
          body.replace(/\r?\n--[\s\S]*$/, "").trim()
        );
      }
      if (/Content-Type:\s*text\/html/i.test(part)) {
        const body = part.split(/\r?\n\r?\n/).slice(1).join("\n\n");
        html = stripQuotedReply(
          stripHtml(body.replace(/\r?\n--[\s\S]*$/, "").trim())
        );
      }
    }
    if (plain) return plain;
    if (html) return html;
  }
  const bodyMatch = source.match(/\r?\n\r?\n([\s\S]*)$/);
  const raw = (bodyMatch?.[1] ?? source).split(/\r?\n--/)[0].trim();
  if (/<html/i.test(raw)) return stripQuotedReply(stripHtml(raw));
  return stripQuotedReply(raw);
}

function buildScheduleHtml(
  changes: string[],
  newPlan: ParsedReply["newPlan"],
  wakeTime: string
): string {
  const items = newPlan
    .map(
      (b) =>
        `<li><strong>${b.time}</strong> — ${escapeHtml(b.task)}${
          b.notes ? ` <em>(${escapeHtml(b.notes)})</em>` : ""
        }</li>`
    )
    .join("");
  const changeList = changes.map((c) => `<li>${escapeHtml(c)}</li>`).join("");
  const inner = `<p style="margin-top:0;">Here is your updated schedule for today:</p>
<ul style="padding-left:20px;">${items}</ul>
${changes.length ? `<p><strong>Changes applied:</strong></p><ul style="padding-left:20px;">${changeList}</ul>` : ""}
<p>Wake time is now <strong>${escapeHtml(wakeTime)}</strong>.</p>`;
  return wrapEmailHtml(inner, {
    footer: "Reply to this email if you need further adjustments.",
  });
}

function parseWakeTime(rawBody: string, parsed: ParsedReply): string | null {
  const combined = `${rawBody} ${parsed.changes.join(" ")}`.toLowerCase();
  const m1 = combined.match(/(\d{1,2}):(\d{2})\s*am/);
  if (m1) return `${m1[1].padStart(2, "0")}:${m1[2]}`;
  const m2 = combined.match(/(?:wake|wore)\s*(?:up)?\s*(?:at|to)?\s*(\d{1,2})(?::(\d{2}))?\s*am/);
  if (m2) return `${m2[1].padStart(2, "0")}:${m2[2] ?? "00"}`;
  return null;
}

async function applyUpdates(
  userId: string,
  parsed: ParsedReply,
  rawBody: string
): Promise<string | null> {
  const newWake = parseWakeTime(rawBody, parsed);
  if (newWake) {
    await db.user.update({ where: { id: userId }, data: { wakeTime: newWake } });
    return newWake;
  }
  const user = await db.user.findUnique({ where: { id: userId } });
  return user?.wakeTime ?? null;
}

async function handleScheduleReply(
  schedule: {
    id: string;
    userId: string;
    emailMessageId: string | null;
    emailSubject: string | null;
    generatedPlan: string;
    user: { email: string };
  },
  cleanBody: string
): Promise<void> {
  console.log(`[imap] Processing reply: "${cleanBody.slice(0, 80)}..."`);

  let parsed;
  try {
    parsed = await parseReplyIntent(schedule.generatedPlan, cleanBody);
  } catch (e) {
    if (e instanceof GeminiQuotaError) {
      await sendEmail(
        schedule.user.email,
        "AI Scheduler — limit reached",
        wrapEmailHtml(`<p>${escapeHtml(e.message)}</p>`)
      );
    }
    throw e;
  }
  const wakeTime = await applyUpdates(schedule.userId, parsed, cleanBody);
  const replyHtml = buildScheduleHtml(
    parsed.changes,
    parsed.newPlan,
    wakeTime ?? "06:30"
  );

  await db.schedule.update({
    where: { id: schedule.id },
    data: { generatedPlan: replyHtml },
  });

  const replySubject = schedule.emailSubject
    ? `Re: ${schedule.emailSubject.replace(/^Re:\s*/i, "")}`
    : "Re: Your schedule";

  await sendEmail(
    schedule.user.email,
    replySubject,
    replyHtml,
    schedule.emailMessageId!
  );

  await db.reply.create({
    data: {
      scheduleId: schedule.id,
      rawBody: cleanBody,
      parsedChanges: JSON.stringify(parsed.changes),
      replySentAt: new Date(),
    },
  });

  console.log(`[imap] Sent updated schedule to ${schedule.user.email}`);
}

type ReplyJob = {
  schedule: {
    id: string;
    userId: string;
    emailMessageId: string | null;
    emailSubject: string | null;
    generatedPlan: string;
    user: { email: string };
  };
  cleanBody: string;
};

async function collectReplyJobs(client: ImapFlow): Promise<ReplyJob[]> {
  const schedules = await db.schedule.findMany({
    where: {
      emailMessageId: { not: null },
      replies: { none: {} },
      sentAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
    },
    include: { user: true },
    orderBy: { sentAt: "desc" },
    take: 10,
  });

  if (schedules.length === 0) return [];

  const jobs: ReplyJob[] = [];
  const seenUids = new Set<number>();

  for (const schedule of schedules.slice(0, 5)) {
    if (!schedule.emailMessageId) continue;
    const msgId = schedule.emailMessageId;
    const queries = [
      { header: { "In-Reply-To": msgId } },
      { header: { "In-Reply-To": `<${normalizeId(msgId)}>` } },
    ];
    for (const query of queries) {
      const uids = asUids(await client.search(query, { uid: true }));
      for (const uid of uids) {
        if (seenUids.has(uid)) continue;
        seenUids.add(uid);

        for await (const message of client.fetch(
          String(uid),
          { source: true, envelope: true },
          { uid: true }
        )) {
          const inReplyTo = message.envelope?.inReplyTo?.[0];
          if (!inReplyTo) continue;
          if (normalizeId(inReplyTo) !== normalizeId(msgId)) continue;

          const cleanBody = extractPlainText(
            message.source?.toString("utf-8") ?? ""
          );
          if (!cleanBody) {
            console.warn(`[imap] Empty reply body uid ${uid}`);
            continue;
          }

          jobs.push({ schedule, cleanBody });
        }
      }
    }
  }
  return jobs;
}

async function processReplyJobs(jobs: ReplyJob[]): Promise<void> {
  for (const job of jobs) {
    try {
      await handleScheduleReply(job.schedule, job.cleanBody);
    } catch (e) {
      console.error(`[imap] Failed to process schedule reply:`, e);
    }
  }
}

export async function processPendingRepliesOnClient(
  client: ImapFlow
): Promise<void> {
  const jobs = await collectReplyJobs(client);
  if (jobs.length > 0) {
    console.log(`[imap] Found ${jobs.length} schedule reply(s)`);
  }
  await processReplyJobs(jobs);
}

async function markSeen(client: ImapFlow, uid: number): Promise<void> {
  await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
}

type InboundJob = {
  uid: number;
  userId: string;
  dedupeKey: string;
  fromAddr: string;
  subject: string;
  body: string;
  user: User;
};

function getAriseKeyword(): string {
  return (process.env.ARISE_KEYWORD ?? "arise").trim().toLowerCase();
}

function containsAriseKeyword(text: string, keyword: string): boolean {
  if (!text || !keyword) return false;
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

function extractMessageId(source: string): string | null {
  const m = source.match(/^Message-ID:\s*<?([^>\r\n]+)>?/im);
  return m?.[1]?.toLowerCase() ?? null;
}

async function loadPendingScheduleReplyIds(): Promise<Set<string>> {
  const schedules = await db.schedule.findMany({
    where: {
      emailMessageId: { not: null },
      replies: { none: {} },
      sentAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
    },
    select: { emailMessageId: true },
  });
  const ids = new Set<string>();
  for (const s of schedules) {
    if (s.emailMessageId) ids.add(normalizeId(s.emailMessageId));
  }
  return ids;
}

async function collectInboundJobs(client: ImapFlow): Promise<InboundJob[]> {
  const processed = loadProcessedInboundIds();
  const pendingScheduleReplyIds = await loadPendingScheduleReplyIds();
  const jobs: InboundJob[] = [];
  const scannedUids = new Set<number>();

  const keyword = getAriseKeyword();
  const registeredUsers = await db.user.findMany({
    where: { accountRole: "user" },
    select: { email: true },
  });

  const unseenUids = asUids(
    await client.search({ seen: false }, { uid: true })
  ).slice(-50);

  const ariseSubjectUids = asUids(
    await client.search({ subject: keyword }, { uid: true })
  ).slice(-15);

  let ariseBodyUids: number[] = [];
  try {
    ariseBodyUids = asUids(
      await client.search({ body: keyword }, { uid: true })
    ).slice(-15);
  } catch {
    /* some servers reject body search */
  }

  const fromUids: number[] = [];
  for (const u of registeredUsers) {
    const uids = asUids(
      await client.search({ from: u.email }, { uid: true })
    ).slice(-8);
    fromUids.push(...uids);
  }

  const uids = [
    ...new Set([
      ...unseenUids,
      ...ariseSubjectUids,
      ...ariseBodyUids,
      ...fromUids,
    ]),
  ].sort((a, b) => a - b);

  if (uids.length === 0) {
    console.log("[imap] No messages to scan for inbound commands");
    return jobs;
  }

  console.log(
    `[imap] Scanning ${uids.length} message(s) (unseen tail: ${unseenUids.length}, arise: ${ariseSubjectUids.length + ariseBodyUids.length})`
  );

  for (const uid of uids) {
    if (scannedUids.has(uid)) continue;
    scannedUids.add(uid);

    for await (const message of client.fetch(
      String(uid),
      { source: true, envelope: true },
      { uid: true }
    )) {
      const inReplyTo = message.envelope?.inReplyTo?.[0] ?? null;
      if (inReplyTo && pendingScheduleReplyIds.has(normalizeId(inReplyTo))) {
        console.log(`[imap] skip uid ${uid}: schedule reply (reply handler)`);
        continue;
      }

      const source = message.source?.toString("utf-8") ?? "";
      const subject = message.envelope?.subject ?? "";
      const body = extractPlainText(source);
      if (!body && !subject.trim()) {
        console.log(`[imap] skip uid ${uid}: empty body and subject`);
        continue;
      }

      const msgId = extractMessageId(source);
      const dedupeKey = msgId ? `mid:${msgId}` : `INBOX:${uid}`;
      if (processed.has(dedupeKey)) continue;

      const fromAddr = message.envelope?.from?.[0]?.address?.toLowerCase();
      if (!fromAddr) {
        console.log(`[imap] skip uid ${uid}: no sender`);
        continue;
      }

      const user = await db.user.findFirst({
        where: { email: fromAddr, accountRole: "user" },
      });
      if (!user) {
        console.log(`[imap] skip uid ${uid}: unregistered ${fromAddr}`);
        continue;
      }

      const isReplyToAssistant = Boolean(inReplyTo);
      const isCommand =
        containsAriseKeyword(subject, keyword) ||
        containsAriseKeyword(body, keyword) ||
        unseenUids.includes(uid) ||
        isReplyToAssistant;

      if (!isCommand) {
        continue;
      }

      jobs.push({
        uid,
        userId: user.id,
        dedupeKey,
        fromAddr,
        subject,
        body,
        user,
      });
    }
  }

  if (jobs.length === 0) {
    console.log("[imap] No new inbound commands");
  } else {
    console.log(`[imap] Found ${jobs.length} inbound command(s)`);
  }
  return jobs;
}

async function processInboundJobs(jobs: InboundJob[]): Promise<number[]> {
  const markedUids: number[] = [];
  for (const job of jobs) {
    console.log(`[imap] inbound command from ${job.fromAddr} (uid ${job.uid})`);
    try {
      await processInboundCommand(job.user, job.subject, job.body);
      markInboundProcessed(job.dedupeKey);
      markedUids.push(job.uid);
      console.log(`[imap] Handled inbound command for ${job.fromAddr}`);
    } catch (e) {
      if (e instanceof GeminiQuotaError) {
        markInboundProcessed(job.dedupeKey);
        markedUids.push(job.uid);
      }
      console.error(
        `[imap] Failed inbound command for ${job.fromAddr}:`,
        e
      );
    }
  }
  return markedUids;
}

function imapClient() {
  return new ImapFlow({
    host: process.env.IMAP_HOST!,
    port: Number(process.env.IMAP_PORT ?? "993"),
    secure: true,
    auth: {
      user: process.env.IMAP_USER!,
      pass: process.env.IMAP_PASS!,
    },
    logger: false,
  });
}

async function markUidsSeen(uids: number[]): Promise<void> {
  if (uids.length === 0) return;
  const client = imapClient();
  await client.connect();
  const lock = await client.getMailboxLock("INBOX");
  try {
    for (const uid of uids) {
      await markSeen(client, uid);
    }
  } finally {
    lock.release();
    await client.logout();
  }
}

export async function runAriseOnClient(client: ImapFlow): Promise<void> {
  const jobs = await collectInboundJobs(client);
  const seenUids = await processInboundJobs(jobs);
  for (const uid of seenUids) {
    await markSeen(client, uid);
  }
}

export async function runInboxPoll(): Promise<void> {
  let replyJobs: ReplyJob[] = [];
  let inboundJobs: InboundJob[] = [];

  const client = imapClient();
  await client.connect();
  const lock = await client.getMailboxLock("INBOX");
  try {
    replyJobs = await collectReplyJobs(client);
    inboundJobs = await collectInboundJobs(client);
  } finally {
    lock.release();
    await client.logout();
  }

  if (replyJobs.length > 0) {
    console.log(`[imap] Found ${replyJobs.length} schedule reply(s)`);
  }
  await processReplyJobs(replyJobs);

  const seenUids = await processInboundJobs(inboundJobs);
  await markUidsSeen(seenUids);
}

export async function runInboxOnClient(client: ImapFlow): Promise<void> {
  const replyJobs = await collectReplyJobs(client);
  const inboundJobs = await collectInboundJobs(client);

  if (replyJobs.length > 0) {
    console.log(`[imap] Found ${replyJobs.length} schedule reply(s)`);
  }
  await processReplyJobs(replyJobs);

  const seenUids = await processInboundJobs(inboundJobs);
  for (const uid of seenUids) {
    await markSeen(client, uid);
  }
}

export async function runArisePoll(): Promise<void> {
  const client = imapClient();
  await client.connect();
  const lock = await client.getMailboxLock("INBOX");
  try {
    await runAriseOnClient(client);
  } finally {
    lock.release();
    await client.logout();
  }
}

export async function pollAriseRequests(client: ImapFlow): Promise<InboundJob[]> {
  return collectInboundJobs(client);
}

export async function pollReplies(): Promise<void> {
  const host = process.env.IMAP_HOST;
  const user = process.env.IMAP_USER;
  const pass = process.env.IMAP_PASS;

  if (!host || !user || !pass) {
    console.warn("[imap] IMAP not configured — skipping");
    return;
  }

  await runInboxPoll();
}
