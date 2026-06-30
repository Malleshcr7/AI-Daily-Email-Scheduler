import { GoogleGenAI } from "@google/genai";
import type { Task, User } from "@prisma/client";
import { escapeHtml } from "@/lib/email-template";
import {
  acquireGeminiSlot,
  estimateTokens,
  GeminiQuotaError,
  recordGeminiUsage,
} from "@/lib/gemini-quota";

export type ParsedReply = {
  changes: string[];
  newPlan: { time: string; task: string; notes: string }[];
};

export type InboundIntent =
  | { type: "wake" }
  | { type: "research"; query: string }
  | { type: "create_schedule" }
  | { type: "mail_all_schedules" }
  | { type: "unknown"; message: string };

export { GeminiQuotaError };

const PRIMARY_MODEL =
  process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
const RESEARCH_MODEL =
  process.env.GEMINI_RESEARCH_MODEL?.trim() || "gemini-2.5-flash";

let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");
  if (!client) client = new GoogleGenAI({ apiKey });
  return client;
}

function stripMarkdownFences(text: string): string {
  let cleaned = text.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  }
  return cleaned.trim();
}

type GenerateOptions = {
  model?: string;
  useSearch?: boolean;
  tokensEstimate?: number;
};

function formatGroundingSources(
  metadata: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } | undefined
): string {
  const chunks = metadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const links: string[] = [];
  for (const chunk of chunks) {
    const title = chunk.web?.title?.trim();
    const uri = chunk.web?.uri?.trim();
    if (!title && !uri) continue;
    const key = uri ?? title!;
    if (seen.has(key)) continue;
    seen.add(key);
    if (uri) {
      links.push(
        `<li><a href="${escapeHtml(uri)}">${escapeHtml(title ?? uri)}</a></li>`
      );
    } else if (title) {
      links.push(`<li>${escapeHtml(title)}</li>`);
    }
  }
  if (links.length === 0) return "";
  return `<h3>Sources (Google Search)</h3><ul>${links.join("")}</ul>`;
}

async function generateText(
  prompt: string,
  options: GenerateOptions = {}
): Promise<{
  text: string;
  usage?: { totalTokenCount?: number };
  groundingMetadata?: unknown;
}> {
  const model = options.model ?? PRIMARY_MODEL;
  const tokensEstimate = options.tokensEstimate ?? estimateTokens(prompt);

  acquireGeminiSlot({
    tokensEstimate,
    useSearch: options.useSearch,
  });

  const ai = getClient();
  const config = options.useSearch
    ? { tools: [{ googleSearch: {} }] }
    : undefined;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config,
  });

  const text = response.text ?? "";
  const usage = response.usageMetadata;
  recordGeminiUsage({
    totalTokenCount: usage?.totalTokenCount,
    promptTokenCount: usage?.promptTokenCount,
    candidatesTokenCount: usage?.candidatesTokenCount,
  });

  return {
    text,
    usage: { totalTokenCount: usage?.totalTokenCount },
    groundingMetadata: response.candidates?.[0]?.groundingMetadata,
  };
}

export async function generateDigest(
  user: User,
  tasks: Task[]
): Promise<string> {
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

  const { text } = await generateText(prompt);
  return text;
}

export async function generateIdleSuggestion(user: User): Promise<string> {
  const prompt = `${user.name} is an ${user.role} with interests in: ${user.interests}.
Skills already known: ${user.skillsKnown}.

They have no tasks scheduled today. Pick exactly ONE of these and write a short, engaging HTML email:
1. A concrete AI skill or tool to explore today (be specific, e.g. "Try LangGraph")
2. A book or paper recommendation with a one-line reason why
3. A mini project idea they could prototype in a few hours
4. A casual check-in asking what they are working on today

Write as a friendly, knowledgeable colleague. Warm tone. Simple HTML only — no inline CSS.`;

  const { text } = await generateText(prompt);
  return text;
}

export async function parseReplyIntent(
  originalSchedule: string,
  replyBody: string
): Promise<ParsedReply> {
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

  const { text } = await generateText(prompt);
  const cleaned = stripMarkdownFences(text);
  return JSON.parse(cleaned) as ParsedReply;
}

export async function classifyInboundIntent(
  subject: string,
  body: string,
  user: Pick<User, "name" | "wakeTime" | "role">
): Promise<InboundIntent> {
  const prompt = `Classify this inbound email from ${user.name} (${user.role}, wake ${user.wakeTime}).

Subject: ${subject}
Body:
${body}

Return ONLY valid JSON — one of:
{"type":"wake"}
{"type":"research","query":"..."}
{"type":"create_schedule"}
{"type":"mail_all_schedules"}
{"type":"unknown","message":"..."}

Rules:
- "arise", "woke up", "ready for work", morning check-in → wake
- research, investigate, learn about, explain, summarize a topic → research (put full topic in query)
- create/build/send my schedule, personalized plan for today → create_schedule
- mail/list/export all my schedules, every schedule → mail_all_schedules
- unclear → unknown with brief message

No markdown or text outside JSON.`;

  const { text } = await generateText(prompt, { tokensEstimate: 2000 });
  const cleaned = stripMarkdownFences(text);
  return JSON.parse(cleaned) as InboundIntent;
}

export async function generateResearchReply(
  query: string,
  user: Pick<User, "name" | "role" | "interests">
): Promise<string> {
  const prompt = `You are researching for ${user.name}, an ${user.role}.
Interests: ${user.interests}

Task: ${query}

Use Google Search to find current, accurate information. Write a helpful HTML email report with:
- Clear summary and key findings
- Bullet points where useful
- A "Sources" section listing URLs or site names from search results
- Simple HTML only — no inline CSS

Be thorough but concise.`;

  const { text, groundingMetadata } = await generateText(prompt, {
    model: RESEARCH_MODEL,
    useSearch: true,
    tokensEstimate: 8000,
  });
  const sources = formatGroundingSources(
    groundingMetadata as {
      groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
    }
  );
  return sources && !text.includes("Sources (Google Search)")
    ? `${text}\n${sources}`
    : text;
}
