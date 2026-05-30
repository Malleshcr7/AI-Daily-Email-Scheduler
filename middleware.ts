import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "ai-scheduler-session";

function secret() {
  return new TextEncoder().encode(
    process.env.SESSION_SECRET ?? process.env.GEMINI_API_KEY ?? "dev-secret-change-me"
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(COOKIE)?.value;

  const isApi = pathname.startsWith("/api/");
  const isAuthApi =
    pathname.startsWith("/api/auth/login") ||
    pathname.startsWith("/api/auth/check-email") ||
    pathname === "/api/auth/logout";

  if (isAuthApi) return NextResponse.next();

  const protectedPage =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/tasks") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/schedule");

  const protectedApi =
    pathname.startsWith("/api/tasks") ||
    pathname.startsWith("/api/user") ||
    pathname.startsWith("/api/send-digest") ||
    pathname.startsWith("/api/schedules") ||
    pathname.startsWith("/api/admin");

  if (!protectedPage && !protectedApi) return NextResponse.next();

  if (!token) {
    if (isApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  try {
    const { payload } = await jwtVerify(token, secret());
    if (
      (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) &&
      payload.accountRole !== "admin"
    ) {
      if (isApi) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/schedule", request.url));
    }
  } catch {
    if (isApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/tasks/:path*",
    "/settings/:path*",
    "/schedule/:path*",
    "/api/tasks/:path*",
    "/api/user/:path*",
    "/api/send-digest/:path*",
    "/api/schedules/:path*",
    "/api/admin/:path*",
  ],
};
