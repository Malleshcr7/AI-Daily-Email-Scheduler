import "dotenv/config";
import { db } from "../lib/db";
import { sendEmail } from "../lib/email";
import { generateDigest, generateIdleSuggestion } from "../lib/gemini";
import { getUserId } from "../lib/user-id";

async function main() {
  const userId = getUserId();
  if (!userId) throw new Error("USER_ID not set");

  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("User not found");

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const tasks = await db.task.findMany({
    where: {
      userId,
      status: "pending",
      OR: [{ dueDate: null }, { dueDate: { gte: start, lt: end } }],
    },
  });

  const html =
    tasks.length > 0
      ? await generateDigest(user, tasks)
      : await generateIdleSuggestion(user);

  const todayLabel = start.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const subject = `Your schedule for ${todayLabel}`;

  const messageId = await sendEmail(user.email, subject, html);

  const schedule = await db.schedule.create({
    data: {
      userId,
      date: start,
      generatedPlan: html,
      emailMessageId: messageId,
      emailSubject: subject,
      sentAt: new Date(),
    },
  });

  console.log("Sent to:", user.email);
  console.log("Subject:", subject);
  console.log("Message-ID:", messageId);
  console.log("Schedule ID:", schedule.id);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
