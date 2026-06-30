import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("GEMINI_API_KEY missing");
    process.exit(1);
  }

  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: process.env.GEMINI_RESEARCH_MODEL ?? "gemini-2.5-flash",
    contents:
      "Search latest Gemini API grounding updates and explain in simple words.",
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  console.log("--- text ---");
  console.log(response.text);
  console.log("--- groundingMetadata ---");
  console.log(
    JSON.stringify(response.candidates?.[0]?.groundingMetadata, null, 2)
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
