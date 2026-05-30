import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { buildWelcomeEmail } from "@/lib/welcome-email";

export async function GET() {
  try {
    await requireAdmin();
    const users = await db.user.findMany({
      where: { accountRole: "user" },
      select: {
        id: true,
        email: true,
        name: true,
        accountRole: true,
        createdAt: true,
        _count: { select: { schedules: true, tasks: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ users });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed";
    return NextResponse.json(
      { error: msg },
      { status: msg === "Forbidden" ? 403 : msg === "Unauthorized" ? 401 : 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const name =
      String(body.name ?? "").trim() ||
      email.split("@")[0].replace(/[._]/g, " ");

    if (!email) {
      return NextResponse.json({ error: "Email required" }, { status: 400 });
    }

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "Email already exists" }, { status: 409 });
    }

    const user = await db.user.create({
      data: {
        email,
        name,
        passwordHash: "",
        accountRole: "user",
        interests: "[]",
        skillsKnown: "[]",
      },
    });

    await sendEmail(
      email,
      "You've been added to AI Scheduler",
      buildWelcomeEmail(name, email)
    );

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          accountRole: user.accountRole,
        },
      },
      { status: 201 }
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed";
    return NextResponse.json(
      { error: msg },
      { status: msg === "Forbidden" ? 403 : msg === "Unauthorized" ? 401 : 500 }
    );
  }
}
