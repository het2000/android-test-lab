import { describe, expect, it, vi } from "vitest";
import {
  buildOpponentPrompt,
  estimateOpponent,
  parseOpponentEstimate,
} from "./geminiApi";
import { defaultSettings, GEMINI_MODELS } from "./storage";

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
});
