"use client";

import { useCallback, useEffect, useState } from "react";
import {
  displayToListField,
  listFieldToDisplay,
  type User,
} from "@/lib/types";

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [name, setName] = useState("");
  const [wakeTime, setWakeTime] = useState("05:30");
  const [sleepTime, setSleepTime] = useState("23:00");
  const [role, setRole] = useState("");
  const [interests, setInterests] = useState("");
  const [skillsKnown, setSkillsKnown] = useState("");
  const [tonePreference, setTonePreference] = useState("motivating");

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(""), 3000);
  };

  const loadUser = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/user");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load user");
      const user: User = data.user;
      setName(user.name);
      setWakeTime(user.wakeTime);
      setSleepTime(user.sleepTime);
      setRole(user.role);
      setInterests(listFieldToDisplay(user.interests));
      setSkillsKnown(listFieldToDisplay(user.skillsKnown));
      setTonePreference(user.tonePreference);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load user");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/user", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          wakeTime,
          sleepTime,
          role: role.trim(),
          interests: displayToListField(interests),
          skillsKnown: displayToListField(skillsKnown),
          tonePreference,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to save");
      showToast("Settings saved successfully");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleTestEmail() {
    setSendingTest(true);
    setError("");
    try {
      const res = await fetch("/api/send-digest", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to send test email");
      showToast("Test email sent successfully");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send test email");
    } finally {
      setSendingTest(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl p-6 font-[family-name:var(--font-geist-sans)]">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold text-gray-900">Settings</h1>
        <p className="mt-1 text-sm text-gray-600">
          Update your profile and email preferences.
        </p>
      </header>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading settings…</p>
      ) : (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
        >
          <div>
            <label className="mb-1 block text-xs text-gray-600">Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-gray-600">
                Wake time
              </label>
              <input
                type="time"
                required
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-gray-600">
                Sleep time
              </label>
              <input
                type="time"
                required
                value={sleepTime}
                onChange={(e) => setSleepTime(e.target.value)}
                className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-gray-600">Role</label>
            <input
              type="text"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-gray-600">
              Interests (comma-separated)
            </label>
            <input
              type="text"
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              placeholder="LLMs, robotics, MLOps"
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-gray-600">
              Skills known (comma-separated)
            </label>
            <input
              type="text"
              value={skillsKnown}
              onChange={(e) => setSkillsKnown(e.target.value)}
              placeholder="Python, PyTorch, RAG"
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-gray-600">
              Tone preference
            </label>
            <select
              value={tonePreference}
              onChange={(e) => setTonePreference(e.target.value)}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              <option value="motivating">Motivating</option>
              <option value="professional">Professional</option>
              <option value="casual">Casual</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              disabled={sendingTest}
              onClick={handleTestEmail}
              className="rounded border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              {sendingTest ? "Sending…" : "Test Email"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
