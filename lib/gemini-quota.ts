import fs from "fs";
import path from "path";

const QUOTA_FILE = path.join(process.cwd(), ".gemini-quota.json");

type RecentEntry = { at: number; tokens: number };

type QuotaState = {
  dayKey: string;
  rpd: number;
  searchRpd: number;
  recent: RecentEntry[];
};

export class GeminiQuotaError extends Error {
  constructor(
    message: string,
    public readonly code: "rpm" | "tpm" | "rpd" | "search_rpd"
  ) {
    super(message);
    this.name = "GeminiQuotaError";
  }
}

function envInt(name: string, fallback: number): number {
  const v = process.env[name];
  if (!v) return fallback;
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function getQuotaLimits() {
  return {
    rpm: envInt("GEMINI_RPM", 15),
    tpm: envInt("GEMINI_TPM", 250_000),
    rpd: envInt("GEMINI_RPD", 500),
    searchRpd: envInt("GEMINI_SEARCH_RPD", 1500),
  };
}

function getDayKey(): string {
  const tz = process.env.GEMINI_RESET_TZ ?? "UTC";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function loadState(): QuotaState {
  try {
    const raw = fs.readFileSync(QUOTA_FILE, "utf8");
    const parsed = JSON.parse(raw) as QuotaState;
    return {
      dayKey: parsed.dayKey ?? "",
      rpd: parsed.rpd ?? 0,
      searchRpd: parsed.searchRpd ?? 0,
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
    };
  } catch {
    return { dayKey: "", rpd: 0, searchRpd: 0, recent: [] };
  }
}

function saveState(state: QuotaState): void {
  fs.writeFileSync(QUOTA_FILE, JSON.stringify(state));
}

function pruneRecent(recent: RecentEntry[], now: number): RecentEntry[] {
  const cutoff = now - 60_000;
  return recent.filter((e) => e.at >= cutoff);
}

export type AcquireOptions = {
  tokensEstimate?: number;
  useSearch?: boolean;
};

export function acquireGeminiSlot(options: AcquireOptions = {}): void {
  const limits = getQuotaLimits();
  const now = Date.now();
  const dayKey = getDayKey();
  const state = loadState();

  if (state.dayKey !== dayKey) {
    state.dayKey = dayKey;
    state.rpd = 0;
    state.searchRpd = 0;
  }

  state.recent = pruneRecent(state.recent, now);

  if (state.rpd >= limits.rpd) {
    throw new GeminiQuotaError(
      "Daily Gemini request limit reached (500). Resets tomorrow.",
      "rpd"
    );
  }

  if (options.useSearch && state.searchRpd >= limits.searchRpd) {
    throw new GeminiQuotaError(
      "Daily research (Google Search) limit reached (1500). Resets tomorrow.",
      "search_rpd"
    );
  }

  if (state.recent.length >= limits.rpm) {
    throw new GeminiQuotaError(
      "Too many requests per minute (15). Try again in a minute.",
      "rpm"
    );
  }

  const tokensEstimate = options.tokensEstimate ?? 4000;
  const tpmUsed = state.recent.reduce((s, e) => s + e.tokens, 0);
  if (tpmUsed + tokensEstimate > limits.tpm) {
    throw new GeminiQuotaError(
      "Token rate limit exceeded (250k/min). Try again shortly.",
      "tpm"
    );
  }

  state.rpd += 1;
  if (options.useSearch) state.searchRpd += 1;
  state.recent.push({ at: now, tokens: tokensEstimate });
  saveState(state);
}

export function recordGeminiUsage(metadata?: {
  totalTokenCount?: number;
  promptTokenCount?: number;
  candidatesTokenCount?: number;
}): void {
  const total =
    metadata?.totalTokenCount ??
    (metadata?.promptTokenCount ?? 0) + (metadata?.candidatesTokenCount ?? 0);
  if (!total || total <= 0) return;

  const state = loadState();
  const now = Date.now();
  state.recent = pruneRecent(state.recent, now);
  if (state.recent.length === 0) return;

  const last = state.recent[state.recent.length - 1]!;
  last.tokens = Math.max(last.tokens, total);
  saveState(state);
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
