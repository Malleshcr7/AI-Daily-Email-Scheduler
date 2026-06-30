import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sendDigestForUser } from "@/lib/digest";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let scheduledAt: Date | undefined;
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

    const result = await sendDigestForUser(session.userId, {
      scheduledAt,
      taskTitle,
      taskId,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("POST /api/send-digest failed:", error);
    const message =
      error instanceof Error ? error.message : "Failed to send digest";
    const status = message === "User not found" ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
