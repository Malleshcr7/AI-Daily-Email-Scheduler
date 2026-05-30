import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const schedules = await db.schedule.findMany({
      where: { userId: session.userId },
      include: { replies: true },
      orderBy: { sentAt: "desc" },
    });

    return NextResponse.json({ schedules });
  } catch (error) {
    console.error("GET /api/schedules failed:", error);
    return NextResponse.json(
      { error: "Failed to fetch schedules" },
      { status: 500 }
    );
  }
}
