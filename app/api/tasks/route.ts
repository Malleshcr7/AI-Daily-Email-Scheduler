import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

const PRIORITIES = ["low", "medium", "high"] as const;
const STATUSES = ["pending", "done", "skipped"] as const;

const priorityRank: Record<string, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

async function requireUserId() {
  const session = await getSession();
  if (!session) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { userId: session.userId };
}

export async function GET() {
  try {
    const auth = await requireUserId();
    if (auth.error) return auth.error;

    const tasks = await db.task.findMany({
      where: { userId: auth.userId },
    });

    tasks.sort(
      (a, b) =>
        (priorityRank[a.priority] ?? 99) - (priorityRank[b.priority] ?? 99)
    );

    return NextResponse.json({ tasks });
  } catch (error) {
    console.error("GET /api/tasks failed:", error);
    return NextResponse.json(
      { error: "Failed to fetch tasks" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireUserId();
    if (auth.error) return auth.error;

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const title = body.title;
    if (typeof title !== "string" || !title.trim()) {
      return NextResponse.json({ error: "title is required" }, { status: 400 });
    }

    if (
      body.priority !== undefined &&
      (typeof body.priority !== "string" ||
        !PRIORITIES.includes(body.priority as (typeof PRIORITIES)[number]))
    ) {
      return NextResponse.json(
        { error: "priority must be low, medium, or high" },
        { status: 400 }
      );
    }

    const task = await db.task.create({
      data: {
        userId: auth.userId,
        title: title.trim(),
        description:
          typeof body.description === "string" ? body.description : undefined,
        priority:
          typeof body.priority === "string" ? body.priority : undefined,
        estimatedMins:
          typeof body.estimatedMins === "number"
            ? body.estimatedMins
            : undefined,
        dueDate:
          typeof body.dueDate === "string" ? new Date(body.dueDate) : undefined,
      },
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    console.error("POST /api/tasks failed:", error);
    return NextResponse.json(
      { error: "Failed to create task" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireUserId();
    if (auth.error) return auth.error;

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const id = body.id;
    if (typeof id !== "string" || !id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const data: Record<string, unknown> = {};
    const allowed = [
      "title",
      "description",
      "priority",
      "estimatedMins",
      "dueDate",
      "status",
    ] as const;

    for (const key of allowed) {
      if (body[key] !== undefined) {
        data[key] = body[key];
      }
    }

    if (
      data.priority !== undefined &&
      (typeof data.priority !== "string" ||
        !PRIORITIES.includes(data.priority as (typeof PRIORITIES)[number]))
    ) {
      return NextResponse.json(
        { error: "priority must be low, medium, or high" },
        { status: 400 }
      );
    }

    if (
      data.status !== undefined &&
      (typeof data.status !== "string" ||
        !STATUSES.includes(data.status as (typeof STATUSES)[number]))
    ) {
      return NextResponse.json(
        { error: "status must be pending, done, or skipped" },
        { status: 400 }
      );
    }

    if (typeof data.title === "string") {
      data.title = data.title.trim();
      if (!data.title) {
        return NextResponse.json(
          { error: "title cannot be empty" },
          { status: 400 }
        );
      }
    }

    if (typeof data.dueDate === "string") {
      data.dueDate = new Date(data.dueDate);
    }

    const result = await db.task.updateMany({
      where: { id, userId: auth.userId },
      data: data as Parameters<typeof db.task.updateMany>[0]["data"],
    });

    if (result.count === 0) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const task = await db.task.findUnique({ where: { id } });
    return NextResponse.json({ task });
  } catch (error) {
    console.error("PATCH /api/tasks failed:", error);
    return NextResponse.json(
      { error: "Failed to update task" },
      { status: 500 }
    );
  }
}
