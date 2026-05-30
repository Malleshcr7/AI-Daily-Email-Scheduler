import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

const COOKIE = "ai-scheduler-session";

export type SessionUser = {
  userId: string;
  email: string;
  accountRole: "admin" | "user";
  name: string;
};

function secret() {
  const s = process.env.SESSION_SECRET ?? process.env.GEMINI_API_KEY ?? "dev-secret-change-me";
  return new TextEncoder().encode(s);
}

export async function createSession(user: SessionUser) {
  const token = await new SignJWT({
    userId: user.userId,
    email: user.email,
    accountRole: user.accountRole,
    name: user.name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("7d")
    .sign(secret());

  cookies().set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function destroySession() {
  cookies().delete(COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return {
      userId: payload.userId as string,
      email: payload.email as string,
      accountRole: payload.accountRole as "admin" | "user",
      name: payload.name as string,
    };
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  return session;
}

export async function requireAdmin(): Promise<SessionUser> {
  const session = await requireSession();
  if (session.accountRole !== "admin") throw new Error("Forbidden");
  return session;
}

export function isPasswordlessUser(passwordHash: string) {
  return !passwordHash;
}

export async function getUserByEmail(email: string) {
  return db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
}

export async function checkEmailLogin(email: string) {
  const user = await getUserByEmail(email);
  if (!user) return { found: false as const };
  return {
    found: true as const,
    needsPassword:
      user.accountRole === "admin" || !isPasswordlessUser(user.passwordHash),
    accountRole: user.accountRole as "admin" | "user",
  };
}

export async function loginUser(email: string, password?: string) {
  const user = await getUserByEmail(email);
  if (!user) return null;

  if (user.accountRole === "admin") {
    if (!password) return null;
    const bcrypt = await import("bcryptjs");
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return null;
    return user;
  }

  if (isPasswordlessUser(user.passwordHash)) {
    return user;
  }

  if (!password) return null;
  const bcrypt = await import("bcryptjs");
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return null;
  return user;
}

export async function verifyPassword(email: string, password: string) {
  return loginUser(email, password);
}

export async function hashPassword(password: string) {
  const bcrypt = await import("bcryptjs");
  return bcrypt.hash(password, 10);
}

export function sessionToUser(user: SessionUser) {
  return user;
}
