import { NextResponse } from "next/server";
import { checkEmailLogin } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const { email } = await request.json();
    if (!email) {
      return NextResponse.json({ error: "Email required" }, { status: 400 });
    }

    const result = await checkEmailLogin(email);
    if (!result.found) {
      return NextResponse.json(
        { error: "Email not registered. Ask your admin to add you." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      needsPassword: result.needsPassword,
      accountRole: result.accountRole,
    });
  } catch (error) {
    console.error("check-email failed:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
