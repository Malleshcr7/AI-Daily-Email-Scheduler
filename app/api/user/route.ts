import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

const TONE_OPTIONS = ["motivating", "professional", "casual"] as const;

const ALLOWED_FIELDS = [
  "name",
  "wakeTime",
  "sleepTime",
  "role",
  "interests",
  "skillsKnown",
  "tonePreference",
] as const;

function sanitizeUser(user: {
  passwordHash?: string;
  [key: string]: unknown;
}) {
  const { passwordHash, ...safe } = user;
  void passwordHash;
  return safe;
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await db.user.findUnique({ where: { id: session.userId } });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ user: sanitizeUser(user) });
  } catch (error) {
    console.error("GET /api/user failed:", error);
    return NextResponse.json(
      { error: "Failed to fetch user" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const data: Record<string, string> = {};
    for (const key of ALLOWED_FIELDS) {
      if (body[key] !== undefined) {
        if (typeof body[key] !== "string") {
          return NextResponse.json(
            { error: `${key} must be a string` },
            { status: 400 }
          );
        }
        data[key] = body[key];
      }
    }

    if (data.name !== undefined && !data.name.trim()) {
      return NextResponse.json({ error: "name cannot be empty" }, { status: 400 });
    }

    if (
      data.tonePreference !== undefined &&
      !TONE_OPTIONS.includes(
        data.tonePreference as (typeof TONE_OPTIONS)[number]
      )
    ) {
      return NextResponse.json(
        { error: "tonePreference must be motivating, professional, or casual" },
        { status: 400 }
      );
    }

    if (data.name) data.name = data.name.trim();

    await db.user.updateMany({
      where: { id: session.userId },
      data,
    });

    const user = await db.user.findUnique({ where: { id: session.userId } });
    return NextResponse.json({
      user: user ? sanitizeUser(user) : null,
    });
  } catch (error) {
    console.error("PATCH /api/user failed:", error);
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    );
  }
}
