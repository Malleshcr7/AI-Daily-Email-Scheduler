import type { Task } from "@/lib/types";

const priorityStyles: Record<string, string> = {
  high: "bg-red-100 text-red-800",
  medium: "bg-yellow-100 text-yellow-800",
  low: "bg-green-100 text-green-800",
};

type TaskCardProps = {
  task: Task;
  onMarkDone: (id: string) => void;
  onDelete: (id: string) => void;
  disabled?: boolean;
};

export function TaskCard({
  task,
  onMarkDone,
  onDelete,
  disabled,
}: TaskCardProps) {
  const isDone = task.status === "done";
  const badgeClass =
    priorityStyles[task.priority] ?? "bg-gray-100 text-gray-800";

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <h3
          className={`font-medium ${
            isDone ? "line-through text-gray-400" : "text-gray-900"
          }`}
        >
          {task.title}
        </h3>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${badgeClass}`}
        >
          {task.priority}
        </span>
      </div>

      <p className="mt-2 text-sm text-gray-600">{task.estimatedMins} min</p>

      {task.dueDate && (
        <p className="mt-1 text-sm text-gray-500">
          Due {new Date(task.dueDate).toLocaleDateString()}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        {!isDone && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onMarkDone(task.id)}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Mark done
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onDelete(task.id)}
          className="rounded border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
