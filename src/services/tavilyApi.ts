export interface TavilySearchResult {
  title: string;
  url: string;
  content: string;
}

export interface TavilySearchResponse {
  context: string | null;
  sources: string[];
}

export function buildTavilyQuery(carDescription: string): string {
  return `${carDescription.trim().replace(/\s+/g, " ").slice(0, 160)} 0-100 acceleration test launch control without launch`;
}

export function formatTavilyResults(
  results: TavilySearchResult[],
): TavilySearchResponse {
  const sources: string[] = [];
  const chunks: string[] = [];
  let remaining = 2000;

  for (const result of results.slice(0, 5)) {
    try {
      const url = new URL(result.url);
      if (url.protocol !== "https:" || url.username || url.password) continue;
      const host = url.hostname.replace(/^www\./, "");
      const entry = `${result.title.trim()} (${host}): ${result.content.trim()}`;
      const chunk = entry.slice(0, remaining);
      if (!chunk) break;
      chunks.push(chunk);
      remaining -= chunk.length + 1;
      if (!sources.includes(host)) sources.push(host);
      if (remaining <= 0) break;
    } catch {
      continue;
    }
  }

  return {
    context: chunks.length ? chunks.join("\n").slice(0, 2000) : null,
    sources,
  };
}

export async function searchTavily(
  query: string,
  apiKey: string,
  request: typeof fetch = fetch,
): Promise<TavilySearchResponse> {
  if (!apiKey.trim()) return { context: null, sources: [] };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const payload = await Promise.race([
      (async () => {
        const response = await request("https://api.tavily.com/search", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey.trim()}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ query, search_depth: "basic", max_results: 5 }),
        });
        if (!response.ok) return null;
        return (await response.json()) as unknown;
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Tavily timeout")), 8000);
      }),
    ]);
    if (
      !payload ||
      typeof payload !== "object" ||
      !Array.isArray((payload as { results?: unknown }).results)
    )
      return { context: null, sources: [] };
    const results = (payload as { results: unknown[] }).results.filter(
      (result): result is TavilySearchResult =>
        !!result &&
        typeof result === "object" &&
        typeof (result as TavilySearchResult).title === "string" &&
        typeof (result as TavilySearchResult).url === "string" &&
        typeof (result as TavilySearchResult).content === "string",
    );
    return formatTavilyResults(results);
  } catch {
    return { context: null, sources: [] };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
