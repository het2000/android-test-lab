export type AIProvider =
  | "gemini"
  | "groq"
  | "openrouter"
  | "deepseek"
  | "claude"
  | "custom";

export const LLM_TIMEOUT_MS = 30000;
export const LLM_TIMEOUT_MESSAGE =
  "ШІ не відповів вчасно (таймаут 30 с). Спробуйте ще раз або оберіть швидшого провайдера (напр. Groq) у Гаражі.";

export const AI_PROVIDER_MODELS: Record<AIProvider, readonly string[]> = {
  gemini: ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"],
  groq: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
  openrouter: ["openrouter/free"],
  deepseek: ["deepseek-flash", "deepseek-v4-pro"],
  claude: ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"],
  custom: [],
};

export const AI_PROVIDER_HINTS: Record<AIProvider, string> = {
  gemini: "aistudio.google.com — безкоштовно без картки (у пік може відповідати довше)",
  groq: "console.groq.com — безкоштовно без картки (~100 запитів/день, відповідає за ~1 с)",
  openrouter: "openrouter.ai — безкоштовно без картки (50 запитів/день на openrouter/free)",
  deepseek: "platform.deepseek.com — потрібен платний баланс (дуже дешево)",
  claude: "console.anthropic.com — потрібен платний баланс або API-кредити Max/Team",
  custom: "Вкажіть Base URL, API Key та Model ID сумісного API.",
};

export interface LLMRequest {
  provider: AIProvider;
  apiKey: string;
  model: string;
  prompt: string;
  systemInstruction: string;
  schema?: unknown;
  useGoogleSearch?: boolean;
  customBaseUrl?: string;
}

export function stripReasoningAndFences(text: string): string {
  return text
    .replace(/<think\b[^>]*>[\s\S]*?<\/think\s*>/gi, "")
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .trim();
}

export function parseStrictJson(text: string): unknown {
  const clean = stripReasoningAndFences(text);
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("ШІ повернув некоректний JSON.");
  return JSON.parse(clean.slice(start, end + 1));
}

function requestWithTimeout(
  request: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<{ response: Response; text: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    (async () => {
      const response = await request(url, init);
      return { response, text: await response.text() };
    })(),
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(LLM_TIMEOUT_MESSAGE)),
        LLM_TIMEOUT_MS,
      );
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function openAIEndpoint(input: LLMRequest): { url: string; headers: HeadersInit } {
  const endpoint: Record<Exclude<AIProvider, "gemini" | "claude" | "custom">, string> = {
    groq: "https://api.groq.com/openai/v1/chat/completions",
    openrouter: "https://openrouter.ai/api/v1/chat/completions",
    deepseek: "https://api.deepseek.com/chat/completions",
  };
  const baseUrl = input.customBaseUrl?.trim().replace(/\/$/, "");
  const url = input.provider === "custom"
    ? `${baseUrl}/chat/completions`
    : endpoint[input.provider as keyof typeof endpoint];
  if (!url || (input.provider === "custom" && !baseUrl)) {
    throw new Error("Вкажіть коректний Base URL для власного API.");
  }
  return {
    url,
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
      ...(input.provider === "openrouter"
        ? { "HTTP-Referer": "https://carbattle.ua", "X-Title": "Car Battle UA" }
        : {}),
    },
  };
}

export async function callLLM(
  input: LLMRequest,
  fetcher: typeof fetch = fetch,
): Promise<{ data: unknown; sources: Array<{ title: string; uri: string }> }> {
  let url: string;
  let headers: HeadersInit;
  let body: unknown;

  if (input.provider === "gemini") {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(input.model)}:generateContent`;
    headers = { "Content-Type": "application/json", "x-goog-api-key": input.apiKey };
    body = {
      systemInstruction: { parts: [{ text: input.systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: input.prompt }] }],
      ...(input.useGoogleSearch ? { tools: [{ google_search: {} }] } : {}),
      generationConfig: {
        responseMimeType: "application/json",
        ...(input.schema ? { responseSchema: input.schema } : {}),
        thinkingConfig: { thinkingLevel: "low" },
      },
    };
  } else if (input.provider === "claude") {
    url = "https://api.anthropic.com/v1/messages";
    headers = {
      "x-api-key": input.apiKey,
      "anthropic-version": "2026-10-21",
      "content-type": "application/json",
    };
    body = {
      model: input.model,
      max_tokens: 1024,
      system: input.systemInstruction,
      messages: [{ role: "user", content: input.prompt }],
    };
  } else {
    const endpoint = openAIEndpoint(input);
    url = endpoint.url;
    headers = endpoint.headers;
    body = {
      model: input.model,
      messages: [
        { role: "system", content: input.systemInstruction },
        { role: "user", content: input.prompt },
      ],
      response_format: { type: "json_object" },
    };
  }

  const result = await requestWithTimeout(fetcher, url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  if (!result.response.ok) {
    throw new Error(`${input.provider} request failed (HTTP ${result.response.status})`);
  }
  const payload: unknown = JSON.parse(result.text);
  if (input.provider === "gemini") {
    const candidate = (payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } }> }).candidates?.[0];
    const text = candidate?.content?.parts
      ?.filter((part) => part.thought !== true && typeof part.text === "string")
      .map((part) => part.text)
      .join("") ?? "";
    const sources = candidate?.groundingMetadata?.groundingChunks?.flatMap((chunk) => {
      try {
        const parsedUrl = new URL(chunk.web?.uri ?? "");
        return parsedUrl.protocol === "https:" ? [{ title: chunk.web?.title ?? parsedUrl.hostname, uri: parsedUrl.href }] : [];
      } catch {
        return [];
      }
    }) ?? [];
    return { data: parseStrictJson(text), sources };
  }
  const text = input.provider === "claude"
    ? ((payload as { content?: Array<{ type?: string; text?: string }> }).content ?? [])
        .filter((item) => item.type === "text")
        .map((item) => item.text ?? "")
        .join("")
    : (payload as { choices?: Array<{ message?: { content?: string } }> }).choices?.[0]?.message?.content ?? "";
  return { data: parseStrictJson(text), sources: [] };
}
