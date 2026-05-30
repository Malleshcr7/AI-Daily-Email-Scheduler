import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { generateDigest, generateIdleSuggestion } from "@/lib/gemini";
import { getSession } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let scheduledAt: Date | null = null;
    let taskTitle: string | undefined;
    let taskId: string | undefined;
    try {
      const body = await request.json();
      if (body?.scheduledAt) scheduledAt = new Date(body.scheduledAt);
      if (typeof body?.taskTitle === "string") taskTitle = body.taskTitle.trim();
      if (typeof body?.taskId === "string") taskId = body.taskId;
    } catch {
      // empty body ok
    }

    const user = await db.user.findUnique({ where: { id: session.userId } });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const scheduleDate = scheduledAt ?? new Date();
    const start = new Date(scheduleDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    if (taskTitle) {
      if (taskId) {
        await db.task.updateMany({
          where: { id: taskId, userId: session.userId },
          data: { title: taskTitle, dueDate: scheduleDate, status: "pending" },
        });
      } else {
        await db.task.create({
          data: {
            userId: session.userId,
            title: taskTitle,
            dueDate: scheduleDate,
            status: "pending",
          },
        });
      }
    }

    const tasks = await db.task.findMany({
      where: {
        userId: session.userId,
        status: "pending",
        OR: [{ dueDate: null }, { dueDate: { gte: start, lt: end } }],
      },
    });

    const html =
      tasks.length > 0
        ? await generateDigest(user, tasks)
        : await generateIdleSuggestion(user);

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
        userId: session.userId,
        date: scheduledAt ?? start,
        generatedPlan: html,
        emailMessageId: messageId,
        emailSubject: subject,
        sentAt: new Date(),
      },
    });

    return NextResponse.json({
      success: true,
      scheduleId: schedule.id,
      messageId,
      sentTo: user.email,
    });
  } catch (error) {
    console.error("POST /api/send-digest failed:", error);
    const message =
      error instanceof Error ? error.message : "Failed to send digest";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
