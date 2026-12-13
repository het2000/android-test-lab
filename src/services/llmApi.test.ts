import { afterEach, describe, expect, it, vi } from "vitest";
import {
  callLLM,
  LLM_TIMEOUT_MESSAGE,
  parseStrictJson,
  stripReasoningAndFences,
} from "./llmApi";

afterEach(() => vi.useRealTimers());

const validJSON = JSON.stringify({ opponent_car_name: "BMW M340i", opponent_0_100: 4.6 });
const baseInput = {
  apiKey: "test-secret",
  model: "model-id",
  prompt: "estimate",
  systemInstruction: "return JSON",
};

describe("multi-provider LLM adapters", () => {
  it.each([
    ["groq", "https://api.groq.com/openai/v1/chat/completions", {}],
    ["openrouter", "https://openrouter.ai/api/v1/chat/completions", { "HTTP-Referer": "https://carbattle.ua", "X-Title": "Car Battle UA" }],
    ["deepseek", "https://api.deepseek.com/chat/completions", {}],
    ["custom", "https://api.cohere.ai/compatibility/v1/chat/completions", {}],
  ] as const)("posts compatible JSON requests for %s", async (provider, url, extraHeaders) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: validJSON } }] })),
    );
    const result = await callLLM(
      {
        ...baseInput,
        provider,
        customBaseUrl: "https://api.cohere.ai/compatibility/v1/",
      },
      request,
    );
    expect(request.mock.calls[0][0]).toBe(url);
    expect(request.mock.calls[0][1]).toMatchObject({
      method: "POST",
      headers: {
        Authorization: "Bearer test-secret",
        "Content-Type": "application/json",
        ...extraHeaders,
      },
    });
    expect(JSON.parse(String(request.mock.calls[0][1]?.body)).response_format).toEqual({ type: "json_object" });
    expect(result.data).toMatchObject({ opponent_car_name: "BMW M340i" });
  });

  it("uses the Anthropic messages endpoint and extracts its text block", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ content: [{ type: "text", text: `\`\`\`json\n${validJSON}\n\`\`\`` }] })),
    );
    const result = await callLLM({ ...baseInput, provider: "claude" }, request);
    expect(request.mock.calls[0][0]).toBe("https://api.anthropic.com/v1/messages");
    expect(request.mock.calls[0][1]).toMatchObject({
      headers: {
        "x-api-key": "test-secret",
        "anthropic-version": "2026-10-21",
        "content-type": "application/json",
      },
    });
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toMatchObject({ max_tokens: 1024, model: "model-id" });
    expect(result.data).toMatchObject({ opponent_car_name: "BMW M340i" });
  });

  it("strips reasoning tags and markdown fences before parsing strict JSON", () => {
    const raw = `<think>internal reasoning</think>\n\`\`\`json\n${validJSON}\n\`\`\``;
    expect(stripReasoningAndFences(raw)).toBe(validJSON);
    expect(parseStrictJson(raw)).toMatchObject({ opponent_car_name: "BMW M340i" });
  });

  it("reports the explicit 30 second timeout and clears its timer", async () => {
    vi.useFakeTimers();
    const clearSpy = vi.spyOn(globalThis, "clearTimeout");
    const request = vi.fn<typeof fetch>(() => new Promise(() => {}));
    const pending = callLLM({ ...baseInput, provider: "groq" }, request);
    const rejection = expect(pending).rejects.toThrow(LLM_TIMEOUT_MESSAGE);
    await vi.advanceTimersByTimeAsync(30000);
    await rejection;
    expect(clearSpy).toHaveBeenCalled();
  });
});
