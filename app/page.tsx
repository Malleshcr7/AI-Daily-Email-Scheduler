import Link from "next/link";

export default function Home() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold text-gray-900">AI Scheduler</h1>
      <p className="mt-2 text-gray-600">
        Personal productivity assistant — daily email digest, task management,
        and reply-to-reschedule.
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <Link
          href="/login"
          className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm transition hover:border-gray-300 hover:shadow"
        >
          <h2 className="font-medium text-gray-900">Sign in</h2>
          <p className="mt-1 text-sm text-gray-600">
            Enter your email to access your schedule.
          </p>
        </Link>
        <Link
          href="/admin"
          className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm transition hover:border-gray-300 hover:shadow"
        >
          <h2 className="font-medium text-gray-900">Admin</h2>
          <p className="mt-1 text-sm text-gray-600">
            Add users by email — welcome email sent automatically.
          </p>
        </Link>
      </div>
    </div>
  );
}
