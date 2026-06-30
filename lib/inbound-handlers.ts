import { db } from "@/lib/db";
import { sendDigestForUser } from "@/lib/digest";
import { sendEmail } from "@/lib/email";
import { escapeHtml, wrapEmailHtml } from "@/lib/email-template";
import {
  classifyInboundIntent,
  generateResearchReply,
  GeminiQuotaError,
  type InboundIntent,
} from "@/lib/gemini";
import type { User } from "@prisma/client";

function parseWakeTimeFromBody(body: string): string | null {
  const combined = body.toLowerCase();
  const m1 = combined.match(/(\d{1,2}):(\d{2})\s*am/);
  if (m1) return `${m1[1].padStart(2, "0")}:${m1[2]}`;
  const m2 = combined.match(
    /(?:wake|wore)\s*(?:up)?\s*(?:at|to)?\s*(\d{1,2})(?::(\d{2}))?\s*am/
  );
  if (m2) return `${m2[1].padStart(2, "0")}:${m2[2] ?? "00"}`;
  return null;
}

async function sendQuotaNotice(user: User, err: GeminiQuotaError): Promise<void> {
  const inner = `<p>${escapeHtml(err.message)}</p>`;
  await sendEmail(
    user.email,
    "AI Scheduler — limit reached",
    wrapEmailHtml(inner, { footer: "Limits reset at midnight (configured timezone)." })
  );
}

export async function handleWake(
  user: User,
  body: string
): Promise<void> {
  const newWake = parseWakeTimeFromBody(body);
  if (newWake) {
    await db.user.update({
      where: { id: user.id },
      data: { wakeTime: newWake },
    });
  }

  const inner = `<p style="margin-top:0;font-size:16px;"><strong>I woke up, ready for work.</strong></p>
${newWake ? `<p>Wake time recorded as <strong>${escapeHtml(newWake)}</strong>.</p>` : ""}`;
  await sendEmail(
    user.email,
    "Ready for work",
    wrapEmailHtml(inner, {
      title: "Ready for work",
      footer: "Reply with tasks or email commands anytime.",
    })
  );
}

export async function handleResearch(
  user: User,
  query: string
): Promise<void> {
  const rawHtml = await generateResearchReply(query, user);
  const inner = rawHtml
    .replace(/^[\s\S]*<body[^>]*>/i, "")
    .replace(/<\/body>[\s\S]*$/i, "")
    .trim() || rawHtml;
  const subject =
    query.length > 60 ? `Research: ${query.slice(0, 57)}...` : `Research: ${query}`;
  await sendEmail(user.email, subject, wrapEmailHtml(inner));
}

export async function handleMailAllSchedules(user: User): Promise<void> {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const schedules = await db.schedule.findMany({
    where: { userId: user.id, sentAt: { gte: since } },
    orderBy: { sentAt: "desc" },
    take: 50,
  });

  if (schedules.length === 0) {
    const inner = `<p>You have no schedules sent in the last 30 days.</p>`;
    await sendEmail(
      user.email,
      "Your schedules",
      wrapEmailHtml(inner)
    );
    return;
  }

  const items = schedules
    .map((s) => {
      const date = s.sentAt
        ? s.sentAt.toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "Unknown date";
      const subject = s.emailSubject ?? "Schedule";
      const snippet = s.generatedPlan
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
      return `<li><strong>${escapeHtml(date)}</strong> — ${escapeHtml(subject)}<br/><span style="color:#71717a;font-size:13px;">${escapeHtml(snippet)}${snippet.length >= 120 ? "…" : ""}</span></li>`;
    })
    .join("");

  const inner = `<p style="margin-top:0;">Here are your schedules from the last 30 days (${schedules.length}):</p>
<ul style="padding-left:20px;">${items}</ul>`;
  await sendEmail(
    user.email,
    `Your schedules (${schedules.length})`,
    wrapEmailHtml(inner)
  );
}

function helpEmailHtml(): string {
  return wrapEmailHtml(
    `<p>Supported commands:</p>
<ul style="padding-left:20px;">
<li><strong>arise</strong> — wake acknowledgment</li>
<li><strong>research …</strong> — web-grounded research report</li>
<li><strong>create my schedule</strong> — personalized daily schedule</li>
<li><strong>mail all my schedules</strong> — list recent schedules</li>
<li>Reply to a schedule email to update it</li>
</ul>`,
    { footer: "Send any of the above in a new email to this inbox." }
  );
}

function isWakeKeyword(subject: string, body: string): boolean {
  const keyword = (process.env.ARISE_KEYWORD ?? "arise").trim().toLowerCase();
  if (!keyword) return false;
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`\\b${escaped}\\b`, "i");
  return re.test(subject) || re.test(body);
}

export async function processInboundCommand(
  user: User,
  subject: string,
  body: string
): Promise<void> {
  if (isWakeKeyword(subject, body)) {
    await handleWake(user, body);
    return;
  }

  let intent: InboundIntent;
  try {
    intent = await classifyInboundIntent(subject, body, user);
  } catch (e) {
    if (e instanceof GeminiQuotaError) {
      await sendQuotaNotice(user, e);
      throw e;
    }
    console.warn("[inbound] classify failed, treating as unknown:", e);
    intent = {
      type: "unknown",
      message: "Could not understand your request.",
    };
  }

  try {
    switch (intent.type) {
      case "wake":
        await handleWake(user, body);
        break;
      case "research":
        await handleResearch(user, intent.query);
        break;
      case "create_schedule":
        await sendDigestForUser(user.id);
        break;
      case "mail_all_schedules":
        await handleMailAllSchedules(user);
        break;
      case "unknown":
        await sendEmail(
          user.email,
          "AI Scheduler — help",
          helpEmailHtml()
        );
        break;
    }
  } catch (e) {
    if (e instanceof GeminiQuotaError) {
      await sendQuotaNotice(user, e);
    }
    throw e;
  }
}
