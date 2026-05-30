import { GoogleGenerativeAI } from "@google/generative-ai";
import type { Task, User } from "@prisma/client";

export type ParsedReply = {
  changes: string[];
  newPlan: { time: string; task: string; notes: string }[];
};

function getModel() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  const genAI = new GoogleGenerativeAI(apiKey);
  return genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
}

function stripMarkdownFences(text: string): string {
  let cleaned = text.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  }
  return cleaned.trim();
}

export async function generateDigest(
  user: User,
  tasks: Task[]
): Promise<string> {
  const model = getModel();
  const prompt = `You are a personal AI assistant for ${user.name}, an ${user.role}.
Tone preference: ${user.tonePreference} — keep the voice warm and motivating.

User profile:
- Wake time: ${user.wakeTime}
- Sleep time: ${user.sleepTime}
- Interests: ${user.interests}

Today's tasks:
${JSON.stringify(tasks, null, 2)}

Write a personalized morning schedule email in HTML for the full day. Include:
- A warm greeting
- A time-blocked schedule using their tasks (respect wake/sleep times)
- One motivational line relevant to their work as an AI engineer
- A short note that they can reply to this email to update their schedule

Keep it concise. Use simple HTML only — no inline CSS.`;

  const result = await model.generateContent(prompt);
  return result.response.text();
}

export async function generateIdleSuggestion(user: User): Promise<string> {
  const model = getModel();
  const prompt = `${user.name} is an ${user.role} with interests in: ${user.interests}.
Skills already known: ${user.skillsKnown}.

They have no tasks scheduled today. Pick exactly ONE of these and write a short, engaging HTML email:
1. A concrete AI skill or tool to explore today (be specific, e.g. "Try LangGraph")
2. A book or paper recommendation with a one-line reason why
3. A mini project idea they could prototype in a few hours
4. A casual check-in asking what they are working on today

Write as a friendly, knowledgeable colleague. Warm tone. Simple HTML only — no inline CSS.`;

  const result = await model.generateContent(prompt);
  return result.response.text();
}

export async function parseReplyIntent(
  originalSchedule: string,
  replyBody: string
): Promise<ParsedReply> {
  const model = getModel();
  const prompt = `The user received this schedule email and replied to it.

Original schedule:
${originalSchedule}

User reply:
${replyBody}

Extract what the user wants to change. Return ONLY valid JSON with this exact shape:
{
  "changes": ["description of each change"],
  "newPlan": [{"time": "HH:MM", "task": "task title", "notes": "optional notes"}]
}

Do not include markdown, code fences, or any text outside the JSON object.`;

  const result = await model.generateContent(prompt);
  const text = stripMarkdownFences(result.response.text());
  return JSON.parse(text) as ParsedReply;
}
