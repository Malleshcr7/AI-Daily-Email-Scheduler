import "dotenv/config";
import { db } from "../lib/db";
import { sendEmail } from "../lib/email";
import { parseReplyIntent } from "../lib/gemini";
import { ImapFlow } from "imapflow";

const SCHEDULE_ID = process.env.SCHEDULE_ID ?? "cmpskr1ch00019ccxp5goxjv4";

function normalizeId(id: string): string {
  return id.replace(/^<|>$/g, "").toLowerCase();
}

function messageIdsMatch(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  return normalizeId(a) === normalizeId(b);
}

function stripQuotedReply(body: string): string {
  const decoded = body.replace(/=\r?\n/g, "").replace(/=E2=80=AF/gi, " ");
  const lines = decoded.split(/\r?\n/);
  const cleaned: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (line.startsWith(">")) break;
    if (/^On .+ wrote:?$/i.test(t)) break;
    if (/^On Sat,/i.test(t) && cleaned.length > 0) break;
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

function buildHtml(changes: string[], newPlan: { time: string; task: string; notes: string }[], wakeTime: string) {
  const items = newPlan.map((b) => `<li><strong>${b.time}</strong> — ${b.task}</li>`).join("");
  const changeList = changes.map((c) => `<li>${c}</li>`).join("");
  return `<html><body>
<p>Here is your updated schedule:</p>
<ul>${items}</ul>
${changes.length ? `<p>Changes applied:</p><ul>${changeList}</ul>` : ""}
<p>Wake time is now <strong>${wakeTime}</strong>.</p>
</body></html>`;
}

async function main() {
  const schedule = await db.schedule.findUnique({
    where: { id: SCHEDULE_ID },
    include: { user: true, replies: true },
  });
  if (!schedule?.emailMessageId) throw new Error("Schedule not found");

  const client = new ImapFlow({
    host: process.env.IMAP_HOST!,
    port: 993,
    secure: true,
    auth: { user: process.env.IMAP_USER!, pass: process.env.IMAP_PASS! },
    logger: false,
  });

  await client.connect();
  const lock = await client.getMailboxLock("INBOX");

  try {
    const uids = await client.search(
      { header: { "In-Reply-To": schedule.emailMessageId } },
      { uid: true }
    );
    const uid = Array.isArray(uids) ? uids[0] : null;
    if (!uid) throw new Error("Reply not found in INBOX");

    for await (const msg of client.fetch(String(uid), { source: true, envelope: true }, { uid: true })) {
      const cleanBody = extractPlainText(msg.source?.toString("utf-8") ?? "");
      console.log("Reply body:", cleanBody);

      const parsed = await parseReplyIntent(schedule.generatedPlan, cleanBody);

      let wakeTime = schedule.user.wakeTime;
      const wakeMatch = cleanBody.match(/(\d{1,2}):(\d{2})\s*am/i) || cleanBody.match(/(\d{1,2})\s*am/i);
      if (wakeMatch) {
        const h = wakeMatch[1].padStart(2, "0");
        const m = wakeMatch[2]?.padStart(2, "0") ?? "00";
        wakeTime = `${h}:${m}`;
      }

      await db.user.update({
        where: { id: schedule.userId },
        data: { wakeTime },
      });

      const html = buildHtml(parsed.changes, parsed.newPlan, wakeTime);
      const subject = `Re: ${schedule.emailSubject?.replace(/^Re:\s*/i, "") ?? "Your schedule"}`;

      await sendEmail(schedule.user.email, subject, html, schedule.emailMessageId);

      if (schedule.replies.length === 0) {
        await db.reply.create({
          data: {
            scheduleId: schedule.id,
            rawBody: cleanBody,
            parsedChanges: JSON.stringify(parsed.changes),
            replySentAt: new Date(),
          },
        });
      }

      await db.schedule.update({
        where: { id: schedule.id },
        data: { generatedPlan: html },
      });

      console.log("Updated schedule sent to:", schedule.user.email);
      console.log("Wake time:", wakeTime);
    }
  } finally {
    lock.release();
    await client.logout();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
