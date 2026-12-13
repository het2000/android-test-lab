import { afterEach, describe, expect, it, vi } from "vitest";
import { lookupBazaWeb, normalizePlate, parseBazaHtml } from "./plateApi";

const html = `<!doctype html><html><head><title>AA8515HH</title></head><body>
<script>const owner = "hidden"</script><div class="plate-model-card__content-bottom"><div class="plate-model-card__content-date-model">2013</div><h4>Toyota LAND CRUISER 150</h4></div>
<b>Прикмети</b><span class="plate-model__list-item-text">Чорний, Дизельне паливо, Универсал, 3.0L</span>
<b>VIN</b><span>JTE00000000000000</span><b>Адреса</b><span>м. Київ, район Тестовий</span>
<b>Операція</b><span>Центр 8046 вул. Столичне шосе, 104</span></body></html>`;

afterEach(() => vi.useRealTimers());

describe("keyless Baza-GAI lookup", () => {
  it("normalizes plate whitespace and Cyrillic homoglyphs", () => {
    expect(normalizePlate(" аа 8515 нн ")).toBe("AA8515HH");
  });

  it("extracts the primary vehicle and technical fields from the live page structure", () => {
    const vehicle = parseBazaHtml(html);
    expect(vehicle.name).toBe("2013 Toyota LAND CRUISER 150");
    expect(vehicle.specs).toMatchObject({
      year: "2013",
      fuel: "Дизельне паливо",
      displacement: "3.0 L",
      engine_cc: "3000",
    });
    expect(JSON.stringify(vehicle)).not.toMatch(
      /JTE00000000000000|Київ|Тестовий|8046|Столичне шосе|hidden/,
    );
  });

  it("detects Cloudflare challenge pages and missing plates", () => {
    expect(() =>
      parseBazaHtml("<title>Just a moment</title><div>cf-chl-</div>"),
    ).toThrow(/Cloudflare/);
    expect(() => parseBazaHtml("Номер не знайдено")).toThrow(/не знайдено/);
  });

  it("uses Tavily Extract after a direct HTTP block and strips private details", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("blocked", { status: 403 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                url: "https://baza-gai.com.ua/nomer/AA8515HH",
                raw_content:
                  "Toyota LAND CRUISER 150 2013, Дизельне паливо, 3.0L, VIN JTE00000000000000, м. Київ, Центр 8046",
              },
            ],
          }),
        ),
      );
    const result = await lookupBazaWeb("AA8515HH", "test-key", request);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][0]).toBe("https://api.tavily.com/extract");
    expect(request.mock.calls[1][1]).toMatchObject({
      headers: {
        Authorization: "Bearer test-key",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        urls: ["https://baza-gai.com.ua/nomer/AA8515HH"],
        extract_depth: "basic",
        format: "text",
      }),
    });
    expect(result.name).toContain("Toyota LAND CRUISER 150");
    expect(JSON.stringify(result)).not.toMatch(/JTE00000000000000|Київ|8046/);
  });

  it("reports the Baza-GAI timeout and clears its timer", async () => {
    vi.useFakeTimers();
    const request = vi.fn<typeof fetch>(() => new Promise(() => {}));
    const pending = lookupBazaWeb("AA8515HH", "", request);
    const rejection = expect(pending).rejects.toThrow(
      "Baza-GAI не відповів вчасно. Спробуйте режим «Вручну».",
    );
    await vi.advanceTimersByTimeAsync(10000);
    await rejection;
  });
});
