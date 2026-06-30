import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { wrapEmailHtml } from "@/lib/email-template";
import { generateDigest, generateIdleSuggestion } from "@/lib/gemini";
import type { Task, User } from "@prisma/client";

function buildFallbackScheduleHtml(user: User, tasks: Task[]): string {
  const taskItems =
    tasks.length > 0
      ? tasks
          .map(
            (t) =>
              `<li><strong>${t.title}</strong> — ${t.estimatedMins} min (${t.priority})</li>`
          )
          .join("")
      : "<li>Light review and planning for the day</li>";

  return `<html><body>
<h2>Good morning, ${user.name}!</h2>
<p>Your schedule for today (wake ${user.wakeTime}, sleep ${user.sleepTime}):</p>
<ul>${taskItems}</ul>
</body></html>`;
}

function wrapScheduleBody(html: string): string {
  const inner = html
    .replace(/^[\s\S]*<body[^>]*>/i, "")
    .replace(/<\/body>[\s\S]*$/i, "")
    .trim();
  return wrapEmailHtml(inner || html);
}

async function generateScheduleHtml(user: User, tasks: Task[]): Promise<string> {
  try {
    return tasks.length > 0
      ? await generateDigest(user, tasks)
      : await generateIdleSuggestion(user);
  } catch (e) {
    console.warn("[digest] Gemini unavailable, using fallback template:", e);
    return buildFallbackScheduleHtml(user, tasks);
  }
}

export type SendDigestOptions = {
  scheduledAt?: Date;
  taskTitle?: string;
  taskId?: string;
};

export type SendDigestResult = {
  scheduleId: string;
  messageId: string;
  sentTo: string;
};

export async function sendDigestForUser(
  userId: string,
  options: SendDigestOptions = {}
): Promise<SendDigestResult> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("User not found");

  const scheduleDate = options.scheduledAt ?? new Date();
  const start = new Date(scheduleDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const taskTitle = options.taskTitle?.trim();
  if (taskTitle) {
    if (options.taskId) {
      await db.task.updateMany({
        where: { id: options.taskId, userId },
        data: { title: taskTitle, dueDate: scheduleDate, status: "pending" },
      });
    } else {
      await db.task.create({
        data: {
          userId,
          title: taskTitle,
          dueDate: scheduleDate,
          status: "pending",
        },
      });
    }
  }

  const tasks = await db.task.findMany({
    where: {
      userId,
      status: "pending",
      OR: [{ dueDate: null }, { dueDate: { gte: start, lt: end } }],
    },
  });

  const rawHtml = await generateScheduleHtml(user, tasks);
  const html = wrapScheduleBody(rawHtml);

  const dateLabel = start.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const subject = `Your schedule for ${dateLabel}`;

  const messageId = await sendEmail(user.email, subject, html);

  const schedule = await db.schedule.create({
    data: {
      userId,
      date: options.scheduledAt ?? start,
      generatedPlan: html,
      emailMessageId: messageId,
      emailSubject: subject,
      sentAt: new Date(),
    },
  });

  return {
    scheduleId: schedule.id,
    messageId,
    sentTo: user.email,
  };
}
