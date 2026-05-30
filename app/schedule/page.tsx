"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type ScheduleRow = {
  id: string;
  date: string;
  emailSubject: string | null;
  sentAt: string | null;
  replies: { id: string }[];
};

type TaskOption = {
  id: string;
  title: string;
};

function toDatetimeLocal(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function SchedulePage() {
  const [userEmail, setUserEmail] = useState("");
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [tasks, setTasks] = useState<TaskOption[]>([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [scheduleDateTime, setScheduleDateTime] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [schedRes, taskRes] = await Promise.all([
        fetch("/api/schedules"),
        fetch("/api/tasks"),
      ]);
      const schedData = await schedRes.json();
      const taskData = await taskRes.json();
      if (!schedRes.ok) throw new Error(schedData.error ?? "Failed to load");
      if (!taskRes.ok) throw new Error(taskData.error ?? "Failed to load tasks");
      setSchedules(schedData.schedules);
      setTasks(
        (taskData.tasks ?? [])
          .filter((t: { status: string }) => t.status === "pending")
          .map((t: { id: string; title: string }) => ({
            id: t.id,
            title: t.title,
          }))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const now = new Date();
    now.setHours(8, 0, 0, 0);
    setScheduleDateTime(toDatetimeLocal(now));
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.email) setUserEmail(d.user.email);
      })
      .catch(() => {});
    load();
  }, [load]);

  function onTaskSelect(id: string) {
    setSelectedTaskId(id);
    const t = tasks.find((x) => x.id === id);
    if (t) setTaskTitle(t.title);
  }

  async function sendNow() {
    const title = taskTitle.trim();
    if (!title) {
      setError("Task is required");
      return;
    }
    if (!scheduleDateTime) {
      setError("Date & time is required");
      return;
    }

    setSending(true);
    setError("");
    try {
      const scheduledAt = new Date(scheduleDateTime).toISOString();

      const res = await fetch("/api/send-digest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledAt,
          taskTitle: title,
          taskId: selectedTaskId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to send");

      setToast(`Schedule email sent to ${data.sentTo}`);
      setTimeout(() => setToast(""), 4000);
      setTaskTitle("");
      setSelectedTaskId("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-semibold text-gray-900">Schedule</h1>
      <p className="mt-1 text-sm text-gray-600">
        {userEmail ? (
          <>
            Signed in as <strong>{userEmail}</strong>
          </>
        ) : (
          "Send your daily schedule email and track progress."
        )}
      </p>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white">
          {toast}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="font-medium text-gray-900">Send schedule email</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-gray-600">Task</label>
            {tasks.length > 0 && (
              <select
                value={selectedTaskId}
                onChange={(e) => onTaskSelect(e.target.value)}
                className="mb-2 w-full rounded border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">— pick existing or type new —</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              required
              placeholder="What do you want to schedule?"
              value={taskTitle}
              onChange={(e) => {
                setTaskTitle(e.target.value);
                setSelectedTaskId("");
              }}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-gray-600">
              Date &amp; Time
            </label>
            <input
              type="datetime-local"
              required
              value={scheduleDateTime}
              onChange={(e) => setScheduleDateTime(e.target.value)}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={sending}
          onClick={sendNow}
          className="mt-4 rounded bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
        >
          {sending ? "Sending…" : "Send schedule email now"}
        </button>
        <p className="mt-2 text-xs text-gray-500">
          Email goes to your registered address. Reply to update your schedule.
        </p>
      </div>

      <div className="mt-6 flex gap-3">
        <Link
          href="/tasks"
          className="text-sm text-gray-600 underline hover:text-gray-900"
        >
          Manage tasks
        </Link>
        <Link
          href="/settings"
          className="text-sm text-gray-600 underline hover:text-gray-900"
        >
          Settings
        </Link>
      </div>

      <div className="mt-8">
        <h2 className="font-medium text-gray-900">Schedule progress</h2>
        {loading ? (
          <p className="mt-2 text-sm text-gray-500">Loading…</p>
        ) : schedules.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">No schedules sent yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {schedules.map((s) => (
              <li
                key={s.id}
                className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm"
              >
                <div className="font-medium text-gray-900">
                  {s.emailSubject ?? "Schedule"}
                </div>
                <div className="mt-1 text-gray-600">
                  Scheduled: {new Date(s.date).toLocaleString()}
                </div>
                <div className="text-gray-600">
                  Sent:{" "}
                  {s.sentAt ? new Date(s.sentAt).toLocaleString() : "—"}
                </div>
                <div className="text-gray-600">
                  Replies: {s.replies.length}
                  {s.replies.length > 0 ? " ✓ updated" : " — awaiting reply"}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
