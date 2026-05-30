export type Task = {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  priority: string;
  estimatedMins: number;
  dueDate: string | null;
  status: string;
  createdAt: string;
};

export type User = {
  id: string;
  email: string;
  name: string;
  wakeTime: string;
  sleepTime: string;
  role: string;
  interests: string;
  skillsKnown: string;
  tonePreference: string;
  createdAt: string;
};

export function listFieldToDisplay(value: string): string {
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.map(String).join(", ");
    }
  } catch {
    // not JSON
  }
  return value;
}

export function displayToListField(csv: string): string {
  const items = csv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return JSON.stringify(items);
}
