import "dotenv/config";
import cron from "node-cron";
import { pollReplies } from "../lib/imap";

const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

cron.schedule("30 5 * * *", async () => {
  const ts = new Date().toISOString();
  console.log(`[${ts}] Running 5:30 AM digest...`);
  try {
    const res = await fetch(`${baseUrl}/api/send-digest`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        typeof data.error === "string" ? data.error : res.statusText
      );
    }
    console.log(`[${ts}] Digest success:`, data);
  } catch (error) {
    console.error(`[${ts}] Digest error:`, error);
  }
});

cron.schedule("*/5 * * * *", async () => {
  const ts = new Date().toISOString();
  console.log(`[${ts}] Polling replies...`);
  try {
    await pollReplies();
    console.log(`[${ts}] Reply poll complete`);
  } catch (error) {
    console.error(`[${ts}] Reply poll error:`, error);
  }
});

console.log("Scheduler started (digest: 5:30 AM daily, inbox poll: every 5 min)");
console.log(`Digest target: ${baseUrl}/api/send-digest`);
console.log(`Wake keyword: ${process.env.ARISE_KEYWORD ?? "arise"} (no AI)`);
console.log(
  `Gemini: ${process.env.GEMINI_MODEL ?? "gemini-3.1-flash-lite"} | RPM ${process.env.GEMINI_RPM ?? "15"} TPM ${process.env.GEMINI_TPM ?? "250000"} RPD ${process.env.GEMINI_RPD ?? "500"} | Search RPD ${process.env.GEMINI_SEARCH_RPD ?? "1500"}`
);
