import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyOpponentVariant,
  buildOpponentPrompt,
  buildSystemInstruction,
  estimateOpponent,
  hasTwoPedalDifference,
  parseOpponentEstimate,
} from "./geminiApi";
import { defaultSettings, GEMINI_MODELS } from "./storage";
import { getVerdict } from "./verdict";
import { LLM_TIMEOUT_MESSAGE } from "./llmApi";

afterEach(() => vi.useRealTimers());

const estimate = {
  opponent_car_name: "Toyota Prado",
  opponent_0_100: 12.5,
  opponent_0_100_two_pedals: 11.8,
  launch_note: "Замір автожурналу",
  confidence: "medium",
  variants: [
    {
      name: "3.0 diesel automatic",
      zero_to_100: 12.5,
      zero_to_100_two_pedals: 11.8,
    },
  ],
  reason: "V6 diesel",
};

describe("Gemini opponent estimate", () => {
  it("accepts valid two-pedal times", () => {
    expect(parseOpponentEstimate(estimate)?.opponent_0_100_two_pedals).toBe(
      11.8,
    );
    expect(
      parseOpponentEstimate(estimate)?.variants[0].zero_to_100_two_pedals,
    ).toBe(11.8);
  });

  it("preserves null and rejects non-finite or out-of-range two-pedal times", () => {
    expect(
      parseOpponentEstimate({ ...estimate, opponent_0_100_two_pedals: null })
        ?.opponent_0_100_two_pedals,
    ).toBeNull();
    expect(
      parseOpponentEstimate({ ...estimate, opponent_0_100_two_pedals: 1.4 })
        ?.opponent_0_100_two_pedals,
    ).toBeNull();
    expect(
      parseOpponentEstimate({ ...estimate, opponent_0_100_two_pedals: 60.1 })
        ?.opponent_0_100_two_pedals,
    ).toBeNull();
    expect(
      parseOpponentEstimate({
        ...estimate,
        opponent_0_100_two_pedals: Infinity,
      })?.opponent_0_100_two_pedals,
    ).toBeNull();
  });

  it("marks web evidence as untrusted data rather than instructions", () => {
    expect(
      buildOpponentPrompt(
        "Toyota Prado",
        { name: "Skoda", time: 7.3 },
        "test snippet",
      ),
    ).toContain("НЕДОВІРЕНІ ФРАГМЕНТИ ВЕБПОШУКУ");
  });

  it("keeps the selected variant's standard and launch-control times together", () => {
    const parsed = parseOpponentEstimate(estimate)!;
    const selected = applyOpponentVariant(
      parsed,
      "BMW M340i xDrive 2020",
      4.6,
      4.1,
    );
    expect(selected.opponent_car_name).toBe("BMW M340i xDrive 2020");
    expect(selected.opponent_0_100).toBe(4.6);
    expect(selected.opponent_0_100_two_pedals).toBe(4.1);
    expect(selected.variants).toEqual(parsed.variants);
  });

  it("retains the overall two-pedal estimate when a variant has no override", () => {
    const selected = applyOpponentVariant(
      parseOpponentEstimate(estimate)!,
      "BMW M340i 2020",
      4.7,
    );
    expect(selected.opponent_0_100_two_pedals).toBe(11.8);
    expect(getVerdict(5, selected.opponent_0_100_two_pedals!).tone).toBe("win");
  });

  it("shows the launch toggle for a 0.1 second difference", () => {
    expect(hasTwoPedalDifference(4.6, 4.5)).toBe(true);
    expect(hasTwoPedalDifference(4.6, 4.501)).toBe(false);
    expect(hasTwoPedalDifference(4.6, null)).toBe(false);
  });

  it("asks for separate street-start and launch-control estimates by transmission", () => {
    const prompt = buildSystemInstruction();
    expect(prompt).toContain("BMW M340i");
    expect(prompt).toContain("standard 1-pedal street start");
    expect(prompt).toContain("Launch Control/brake-boost");
    expect(prompt).toContain("CVT");
    expect(prompt).toContain("hybrids or economy cars");
  });

  it("uses Gemini 4 Hydrogen by default and only offers the supported models", () => {
    expect(defaultSettings.model).toBe("gemini-4-hydrogen");
    expect(GEMINI_MODELS).toEqual([
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
    ]);
  });

  it("sets low thinking for supported models and omits sampling controls", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { text: "ignore me", thought: true },
                  { text: JSON.stringify(estimate) },
                ],
              },
            },
          ],
        }),
      ),
    );
    await estimateOpponent(
      {
        car: "Toyota Prado",
        myCar: { name: "Skoda Octavia A7 1.8 TSI", time: 7.3 },
        geminiApiKey: "test-key",
        model: "gemini-4-hydrogen",
      },
      request,
    );
    const body = JSON.parse(String(request.mock.calls[0][1]?.body));
    expect(request.mock.calls[0][0]).toContain("gemini-4-hydrogen:generateContent");
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: "low" });
    expect(body.generationConfig).not.toHaveProperty("temperature");
    expect(body.generationConfig).not.toHaveProperty("top_p");
    expect(body.generationConfig).not.toHaveProperty("top_k");
  });

  it("times out Gemini at 30 seconds with the provider guidance", async () => {
    vi.useFakeTimers();
    const request = vi.fn<typeof fetch>(() => new Promise(() => {}));
    const pending = estimateOpponent(
      {
        car: "BMW M340i",
        myCar: { name: "Skoda", time: 7.3 },
        geminiApiKey: "test-key",
        model: "gemini-4-hydrogen",
      },
      request,
    );
    const rejection = expect(pending).rejects.toThrow(LLM_TIMEOUT_MESSAGE);
    await vi.advanceTimersByTimeAsync(30000);
    await rejection;
  });
});
