import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildTavilyQuery,
  formatTavilyResults,
  searchTavily,
} from "./tavilyApi";

afterEach(() => vi.useRealTimers());

describe("Tavily search", () => {
  it("targets acceleration tests and launch-control terminology", () => {
    const query = buildTavilyQuery("BMW   M340i xDrive 2020");
    expect(query).toBe(
      "BMW M340i xDrive 2020 0-100 acceleration test launch control without launch",
    );
    expect(query).not.toContain("two pedals");
  });

  it("formats source hosts and caps context at 2000 characters", () => {
    const result = formatTavilyResults(
      Array.from({ length: 5 }, (_, index) => ({
        title: `Test ${index}`,
        url: `https://www.example${index}.com/article`,
        content: "a".repeat(1000),
      })),
    );
    expect(result.context).toHaveLength(2000);
    expect(result.sources).toEqual([
      "example0.com",
      "example1.com",
    ]);
  });

  it("sends the expected request and formats response sources", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              title: "Road test",
              url: "https://www.zeperfs.com/test",
              content: "0-100: 12.3 s",
            },
          ],
        }),
      ),
    );
    const response = await searchTavily(
      "Prado acceleration",
      "test-key",
      request,
    );
    expect(request).toHaveBeenCalledWith(
      "https://api.tavily.com/search",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer test-key" }),
        body: JSON.stringify({
          query: "Prado acceleration",
          search_depth: "basic",
          max_results: 5,
        }),
      }),
    );
    expect(response).toEqual({
      context: "Road test (zeperfs.com): 0-100: 12.3 s",
      sources: ["zeperfs.com"],
    });
  });

  it("gracefully falls back for missing keys, HTTP errors, and network errors", async () => {
    const unavailable = { context: null, sources: [] };
    expect(await searchTavily("query", "")).toEqual(unavailable);
    expect(
      await searchTavily(
        "query",
        "key",
        vi
          .fn<typeof fetch>()
          .mockResolvedValue(new Response("", { status: 500 })),
      ),
    ).toEqual(unavailable);
    expect(
      await searchTavily(
        "query",
        "key",
        vi.fn<typeof fetch>().mockRejectedValue(new Error("offline")),
      ),
    ).toEqual(unavailable);
    expect(
      await searchTavily(
        "query",
        "key",
        vi
          .fn<typeof fetch>()
          .mockResolvedValue(new Response("invalid", { status: 200 })),
      ),
    ).toEqual(unavailable);
  });

  it("returns the silent fallback for a timed-out request", async () => {
    vi.useFakeTimers();
    const request = vi.fn<typeof fetch>(() => new Promise(() => {}));
    const search = searchTavily("query", "key", request);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(search).resolves.toEqual({
      context: null,
      sources: [],
    });
  });
});
