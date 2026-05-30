import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { sendEmail } from "../lib/email";

async function main() {
  const db = new PrismaClient();
  const userId = process.env.USER_ID!;
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("User not found");

  const tasks = await db.task.findMany({
    where: { userId, status: "pending" },
  });

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const todayLabel = start.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const blocks = [
    {
      time: user.wakeTime,
      task: "Morning routine & planning",
      notes: "Review today priorities",
    },
    ...tasks.map((t, i) => ({
      time: `${String(9 + i * 2).padStart(2, "0")}:00`,
      task: t.title,
      notes: `${t.estimatedMins} min · ${t.priority} priority`,
    })),
    { time: user.sleepTime, task: "Wind down", notes: "Rest well" },
  ];

  const html = `<html><body>
<h2>Good morning, ${user.name}!</h2>
<p>Here is your schedule for <strong>${todayLabel}</strong>:</p>
<ul>
${blocks.map((b) => `<li><strong>${b.time}</strong> — ${b.task}<br/><em>${b.notes}</em></li>`).join("")}
</ul>
<p>Keep going — great work as an ${user.role}.</p>
<p><strong>Reply to this email</strong> to update your schedule (e.g. "Move LangGraph task to 2pm").</p>
</body></html>`;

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
  console.log("Tasks:", tasks.length);

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
