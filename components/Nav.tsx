"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Me = {
  email: string;
  name: string;
  accountRole: "admin" | "user";
};

export function Nav() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setMe(d.user))
      .catch(() => setMe(null));
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <nav className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-3">
        <Link href="/" className="font-semibold text-gray-900">
          AI Scheduler
        </Link>
        {me ? (
          <>
            {me.accountRole === "admin" && (
              <Link href="/admin" className="text-sm text-gray-600 hover:text-gray-900">
                Admin
              </Link>
            )}
            <Link href="/schedule" className="text-sm text-gray-600 hover:text-gray-900">
              Schedule
            </Link>
            <Link href="/tasks" className="text-sm text-gray-600 hover:text-gray-900">
              Tasks
            </Link>
            <Link href="/settings" className="text-sm text-gray-600 hover:text-gray-900">
              Settings
            </Link>
            <span className="ml-auto text-xs text-gray-500">{me.email}</span>
            <button
              type="button"
              onClick={logout}
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              Logout
            </button>
          </>
        ) : (
          <Link
            href="/login"
            className="ml-auto text-sm text-gray-600 hover:text-gray-900"
          >
            Login
          </Link>
        )}
      </div>
    </nav>
  );
}
