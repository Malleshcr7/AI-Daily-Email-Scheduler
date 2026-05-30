"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "password">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function finishLogin(loginPassword?: string) {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: loginPassword }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Login failed");

    if (data.user.accountRole === "admin") {
      router.push("/admin");
    } else {
      router.push("/schedule");
    }
    router.refresh();
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/check-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Email not found");

      if (data.needsPassword) {
        setStep("password");
      } else {
        await finishLogin();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await finishLogin(password);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center px-6">
      {step === "email" ? (
        <form
          onSubmit={handleEmailSubmit}
          className="w-full rounded-lg border border-gray-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-semibold text-gray-900">Your email</h1>
          <p className="mt-1 text-sm text-gray-600">
            Enter the email your admin added to AI Scheduler
          </p>

          {error && (
            <div className="mt-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="mt-6">
            <label className="mb-1 block text-xs text-gray-600">Email</label>
            <input
              type="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full rounded bg-gray-900 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {loading ? "Checking…" : "Continue to Schedule"}
          </button>
        </form>
      ) : (
        <form
          onSubmit={handlePasswordSubmit}
          className="w-full rounded-lg border border-gray-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-semibold text-gray-900">Password</h1>
          <p className="mt-1 text-sm text-gray-600">{email}</p>

          {error && (
            <div className="mt-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="mt-6">
            <label className="mb-1 block text-xs text-gray-600">Password</label>
            <input
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full rounded bg-gray-900 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>

          <button
            type="button"
            onClick={() => {
              setStep("email");
              setPassword("");
              setError("");
            }}
            className="mt-3 w-full text-sm text-gray-600 hover:text-gray-900"
          >
            ← Back
          </button>
        </form>
      )}
    </div>
  );
}
