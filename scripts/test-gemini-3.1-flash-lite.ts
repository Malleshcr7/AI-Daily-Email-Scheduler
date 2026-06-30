import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("GEMINI_API_KEY missing");
    process.exit(1);
  }

  console.log(`Model: ${MODEL}`);
  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: MODEL,
    contents:
      "Reply in one short sentence: confirm your model name and that you are working.",
  });

  console.log("--- text ---");
  console.log(response.text);
  console.log("--- usageMetadata ---");
  console.log(JSON.stringify(response.usageMetadata, null, 2));
}

main().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
