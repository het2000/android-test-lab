export interface PlateVehicle {
  name: string;
  summary: string;
  specs: Record<string, string>;
  provider: "baza-gai-web";
}

export function normalizePlate(plate: string): string {
  const cyrillic = "АВЕКМНОРСТХІ";
  const latin = "ABEKMHOPCTXI";
  return plate
    .trim()
    .replace(/\s+/g, "")
    .toUpperCase()
    .replace(/[АВЕКМНОРСТХІ]/g, (char) => latin[cyrillic.indexOf(char)]);
}

function decodeHtml(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&#x([\da-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(parseInt(code, 16)),
    )
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function safeText(text: string): string {
  return decodeHtml(text)
    .replace(/\b[A-HJ-NPR-Z0-9]{17}\b/gi, "")
    .replace(/\b(?:VIN|ІПН|РНОКПП)\s*[:#№-]?\s*[^\s,;|]+/gi, "")
    .replace(
      /(?:вул\.|вулиця|проспект|просп\.|провулок|будинок|м\.\s*Київ|м\.\s*Львів|район|область)\s*[^,;|]*/gi,
      "",
    )
    .replace(/(?:центр|тсц|мрев|операц(?:ія|ия)|опер\.)\s*\d*[^,;|]*/gi, "")
    .replace(/\b(?:власник|власниця|owner)\s*[:#-]?\s*[^,;|]*/gi, "")
    .replace(/\s+/g, " ")
    .replace(/^[,;|\s]+|[,;|\s]+$/g, "")
    .trim();
}

function plainText(html: string): string {
  return safeText(
    html
      .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, "\n")
      .replace(/<[^>]*>/g, " "),
  );
}

function parseExtractedText(value: string): PlateVehicle {
  const text = safeText(value);
  const year = text.match(/\b(19\d{2}|20\d{2})\b/)?.[1];
  const brand = text.match(
    /\b(Toyota|Skoda|Škoda|Volkswagen|VW|BMW|Mercedes(?:-Benz)?|Audi|Ford|Honda|Nissan|Hyundai|Kia|Renault|Peugeot|Opel|Mazda|Mitsubishi|Subaru|Volvo|Lexus|Land Rover|Jeep)\b[^\n,;|]{0,70}/i,
  )?.[0];
  if (!brand)
    throw new Error("Baza-GAI: технічні дані автомобіля не знайдено.");
  const specs: Record<string, string> = {};
  if (year) specs.year = year;
  const engine = text.match(
    /\b(\d+(?:[.,]\d+)?)\s*(?:L|л(?:ітр(?:а|ів)?)?)\b/i,
  )?.[1];
  if (engine) specs.displacement = `${engine.replace(",", ".")} L`;
  const fuel = text.match(
    /бензин(?:ове паливо|ов(?:е|ий))?|дизельн(?:е|ий) паливо|дизель|гібрид|електро/iu,
  )?.[0];
  if (fuel) specs.fuel = fuel;
  const weight = text.match(/\b\d{3,4}\s*(?:кг|kg)\b/i)?.[0];
  if (weight) specs.weight = weight;
  const details = [year, fuel, specs.displacement, weight].filter(Boolean);
  return {
    name: [year, brand].filter(Boolean).join(" "),
    summary: details.join("; "),
    specs,
    provider: "baza-gai-web",
  };
}

export function parseBazaHtml(html: string, status = 200): PlateVehicle {
  if (
    status === 403 ||
    /cf-chl-|cloudflare|attention required|checking your browser/i.test(html)
  ) {
    throw new Error("Доступ до Baza-GAI тимчасово обмежений Cloudflare.");
  }
  if (status < 200 || status >= 300)
    throw new Error(`Baza-GAI повернув HTTP ${status}.`);
  if (
    /номер не знайдено|авто не знайдено|нічого не знайдено|no vehicles found/i.test(
      html,
    )
  ) {
    throw new Error(
      "За цим номером авто не знайдено. Перевірте номер або введіть авто вручну.",
    );
  }

  const primaryCard = html.match(
    /plate-model-card__content-date-model[^>]*>\s*(\d{4})[\s\S]{0,1200}?<h4\b[^>]*>([\s\S]*?)<\/h4>/i,
  );
  const year = primaryCard?.[1];
  const brand = primaryCard?.[2];
  if (!brand) {
    if (!html.includes("<")) return parseExtractedText(html);
    throw new Error("Baza-GAI: технічні дані автомобіля не знайдено.");
  }
  const model = plainText(brand);

  const traitMatch =
    html.match(
      /Прикмети[\s\S]{0,800}?plate-model__list-item-text[^>]*>([\s\S]*?)<\/span>/i,
    ) ??
    html.match(
      /Прикмети[\s\S]{0,800}?plate-model-card__list-item-text[^>]*>([\s\S]*?)<\/span>/i,
    );
  const traits = plainText(traitMatch?.[1] ?? "");
  const details: string[] = [];
  if (year) details.push(year);
  if (traits) details.push(traits);
  const specs: Record<string, string> = {};
  if (year) specs.year = year;
  const engine = traits.match(
    /\b(\d+(?:[.,]\d+)?)\s*(?:L|л(?:ітр(?:а|ів)?)?\b)/i,
  )?.[1];
  if (engine) {
    specs.displacement = `${engine.replace(",", ".")} L`;
    specs.engine_cc = String(Math.round(Number(engine.replace(",", ".")) * 1000));
  }
  const fuel = traits.match(
    /бензин(?:ове паливо|ов(?:е|ий))?|дизельн(?:е|ий) паливо|дизель|гібрид|електро/iu,
  )?.[0];
  if (fuel) specs.fuel = fuel;
  const weight = traits.match(/\b\d{3,4}\s*(?:кг|kg)\b/i)?.[0];
  if (weight) specs.weight = weight;
  return {
    name: [year, model].filter(Boolean).join(" "),
    summary: details.join("; "),
    specs,
    provider: "baza-gai-web",
  };
}

export async function lookupBazaWeb(
  plate: string,
  tavilyApiKey = "",
  request: typeof fetch = fetch,
): Promise<PlateVehicle> {
  const normalized = normalizePlate(plate);
  if (!normalized) throw new Error("Введіть номерний знак.");
  const url = `https://baza-gai.com.ua/nomer/${encodeURIComponent(normalized)}`;
  let html = "";
  let status = 0;
  let timedOut = false;
  try {
    let response: Response;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      response = await Promise.race([
        (async () => {
          const result = await request(url, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
              Accept: "text/html,application/xhtml+xml",
              "Accept-Language": "uk-UA,uk;q=0.9",
            },
          });
          status = result.status;
          html = await result.text();
          return result;
        })(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            timedOut = true;
            reject(new Error("Baza-GAI timeout"));
          }, 10000);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    return parseBazaHtml(html, status);
  } catch (error) {
    const fetchError = error as Error & {
      status?: number;
      data?: string | { message?: string };
    };
    status = status || Number(fetchError.status) || 0;
    html = typeof fetchError.data === "string" ? fetchError.data : "";
    const blocked =
      status === 403 ||
      /cloudflare|timeout|failed to fetch/i.test(String(error));
    if (blocked && tavilyApiKey.trim()) {
      let extractTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        const response = await Promise.race([
          request("https://api.tavily.com/extract", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tavilyApiKey.trim()}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              urls: [url],
              extract_depth: "basic",
              format: "text",
            }),
          }),
          new Promise<never>((_, reject) => {
            extractTimer = setTimeout(
              () => reject(new Error("Tavily extract timeout")),
              10000,
            );
          }),
        ]);
        if (!response.ok)
          throw new Error(`Tavily Extract returned HTTP ${response.status}`);
        const payload = (await response.json()) as {
          results?: Array<{
            raw_content?: string;
            content?: string;
            url?: string;
          }>;
        };
        const text = payload.results?.find(
          (item) => !item.url || item.url.includes(normalized),
        );
        if (!text) throw new Error("Tavily Extract returned no matching page");
        return parseBazaHtml(text.raw_content ?? text.content ?? "");
      } catch {
        throw new Error(
          "Не вдалося завантажити дані Baza-GAI (Cloudflare). Перевірте номер або введіть авто вручну.",
        );
      } finally {
        if (extractTimer) clearTimeout(extractTimer);
      }
    }
    if (timedOut) {
      throw new Error(
        "Baza-GAI не відповів вчасно. Спробуйте режим «Вручну».",
      );
    }
    if (
      error instanceof Error &&
      /не знайдено|не знайдений/.test(error.message)
    )
      throw error;
    throw new Error(
      "Не вдалося завантажити Baza-GAI. Перевірте номер або введіть авто вручну.",
    );
  }
}
