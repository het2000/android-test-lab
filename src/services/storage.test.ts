import { describe, expect, it } from "vitest";
import { loadSettings } from "./storage";

function memoryStorage(value: unknown) {
  return { getItem: () => JSON.stringify(value) };
}

describe("AI provider settings", () => {
  it("keeps legacy Gemini keys and model selection as the default provider", () => {
    const settings = loadSettings(
      memoryStorage({ geminiKey: "legacy-key", model: "gemini-3.8-flash" }),
    );
    expect(settings.aiProvider).toBe("gemini");
    expect(settings.apiKeys.gemini).toBe("legacy-key");
    expect(settings.models.gemini).toBe("gemini-3.8-flash");
  });

  it("preserves saved keys and models independently across providers", () => {
    const settings = loadSettings(
      memoryStorage({
        aiProvider: "groq",
        apiKeys: { gemini: "g-key", groq: "q-key", claude: "c-key" },
        models: { gemini: "gemini-4-hydrogen", groq: "openai/gpt-oss-120b" },
      }),
    );
    expect(settings.apiKeys).toMatchObject({ gemini: "g-key", groq: "q-key", claude: "c-key" });
    expect(settings.models).toMatchObject({ gemini: "gemini-4-hydrogen", groq: "openai/gpt-oss-120b" });
  });
});
