import { ImapFlow } from "imapflow";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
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

function extractPlainText(source: string): string {
  const boundaryMatch = source.match(/boundary="?([^"\s;]+)"?/i);
  if (boundaryMatch) {
    const boundary = boundaryMatch[1];
    for (const part of source.split(`--${boundary}`)) {
      if (/Content-Type:\s*text\/plain/i.test(part)) {
        const body = part.split(/\r?\n\r?\n/).slice(1).join("\n\n");
        return stripQuotedReply(body.replace(/\r?\n--[\s\S]*$/, "").trim());
      }
    }
  }
  const bodyMatch = source.match(/\r?\n\r?\n([\s\S]*)$/);
  return stripQuotedReply((bodyMatch?.[1] ?? source).split(/\r?\n--/)[0].trim());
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
  return `<html><body>
<p>Here is your updated schedule for today:</p>
<ul>${items}</ul>
${changes.length ? `<p>Changes applied:</p><ul>${changeList}</ul>` : ""}
<p>Wake time is now <strong>${wakeTime}</strong>.</p>
<p>Reply to this email if you need further adjustments.</p>
</body></html>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

async function processScheduleReply(
  client: ImapFlow,
  schedule: {
    id: string;
    userId: string;
    emailMessageId: string | null;
    emailSubject: string | null;
    generatedPlan: string;
    user: { email: string };
  }
): Promise<boolean> {
  if (!schedule.emailMessageId) return false;

  const msgId = schedule.emailMessageId;
  const queries = [
    { header: { "In-Reply-To": msgId } },
    { header: { "In-Reply-To": `<${normalizeId(msgId)}>` } },
  ];

  for (const query of queries) {
    const uids = asUids(await client.search(query, { uid: true }));
    for (const uid of uids) {
      for await (const message of client.fetch(
        String(uid),
        { source: true, envelope: true },
        { uid: true }
      )) {
        const inReplyTo = message.envelope?.inReplyTo?.[0] ?? null;
        if (!messageIdsMatch(schedule.emailMessageId, inReplyTo)) continue;

        const cleanBody = extractPlainText(
          message.source?.toString("utf-8") ?? ""
        );
        if (!cleanBody) {
          console.warn(`[imap] Empty body for uid ${uid}, skipping`);
          continue;
        }

        console.log(`[imap] Processing: "${cleanBody.slice(0, 80)}..."`);

        const parsed = await parseReplyIntent(
          schedule.generatedPlan,
          cleanBody
        );
        const wakeTime = await applyUpdates(
          schedule.userId,
          parsed,
          cleanBody
        );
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
          schedule.emailMessageId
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
        return true;
      }
    }
  }
  return false;
}

export async function pollReplies(): Promise<void> {
  const host = process.env.IMAP_HOST;
  const user = process.env.IMAP_USER;
  const pass = process.env.IMAP_PASS;
  const port = Number(process.env.IMAP_PORT ?? "993");

  if (!host || !user || !pass) {
    console.warn("[imap] IMAP not configured — skipping");
    return;
  }

  const schedules = await db.schedule.findMany({
    where: {
      emailMessageId: { not: null },
      sentAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      replies: { none: {} },
    },
    include: { user: true },
    orderBy: { sentAt: "desc" },
  });

  if (schedules.length === 0) {
    console.log("[imap] No schedules awaiting replies");
    return;
  }

  const client = new ImapFlow({
    host,
    port,
    secure: true,
    auth: { user, pass },
    logger: false,
  });

  await client.connect();
  const lock = await client.getMailboxLock("INBOX");

  try {
    for (const schedule of schedules) {
      const ok = await processScheduleReply(client, schedule);
      if (!ok) {
        console.log(`[imap] No reply yet for schedule ${schedule.id}`);
      }
    }
  } finally {
    lock.release();
    await client.logout();
  }
}
