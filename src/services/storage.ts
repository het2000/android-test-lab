export type PlateProvider = "baza-gai-web" | "baza" | "nomerauto" | "manual";

export const GEMINI_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
] as const;

export type AIProvider =
  | "gemini"
  | "groq"
  | "openrouter"
  | "deepseek"
  | "claude"
  | "custom";

export const AI_MODELS: Record<AIProvider, readonly string[]> = {
  gemini: GEMINI_MODELS,
  groq: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
  openrouter: ["openrouter/free"],
  deepseek: ["deepseek-flash", "deepseek-v4-pro"],
  claude: ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"],
  custom: [],
};

export interface Settings {
  myCar: string;
  myTime: number | null;
  timeSource?: "manual" | "ai" | null;
  myConfidence?: "high" | "medium" | "low";
  myWithoutSearch?: boolean;
  geminiKey: string;
  tavilyApiKey?: string;
  model: string;
  provider: PlateProvider;
  plateKey: string;
  useGoogleSearch: boolean;
  aiProvider: AIProvider;
  apiKeys: Partial<Record<AIProvider, string>>;
  models: Partial<Record<AIProvider, string>>;
  customBaseUrl: string;
}

export const defaultSettings: Settings = {
  myCar: "",
  myTime: null,
  timeSource: null,
  geminiKey: "",
  tavilyApiKey: "",
  model: "gemini-4-hydrogen",
  provider: "baza-gai-web",
  plateKey: "",
  useGoogleSearch: false,
  aiProvider: "gemini",
  apiKeys: {},
  models: { gemini: "gemini-4-hydrogen" },
  customBaseUrl: "",
};

const SETTINGS_KEY = "car-battle.settings.v1";

export function loadSettings(
  storage: Pick<Storage, "getItem"> = localStorage,
): Settings {
  try {
    const saved: unknown = JSON.parse(storage.getItem(SETTINGS_KEY) ?? "null");
    if (!saved || typeof saved !== "object" || Array.isArray(saved))
      return { ...defaultSettings };
    const value = saved as Partial<Settings>;
    const validAIProvider = (
      candidate: unknown,
    ): candidate is AIProvider =>
      candidate === "gemini" ||
      candidate === "groq" ||
      candidate === "openrouter" ||
      candidate === "deepseek" ||
      candidate === "claude" ||
      candidate === "custom";
    const aiProvider = validAIProvider(value.aiProvider)
      ? value.aiProvider
      : "gemini";
    const apiKeys = value.apiKeys && typeof value.apiKeys === "object"
      ? { ...value.apiKeys }
      : {};
    if (!apiKeys.gemini && typeof value.geminiKey === "string") {
      apiKeys.gemini = value.geminiKey;
    }
    const models = value.models && typeof value.models === "object"
      ? { ...value.models }
      : {};
    if (!models.gemini && typeof value.model === "string" && value.model) {
      models.gemini = value.model;
    }
    return {
      ...defaultSettings,
      ...value,
      myCar: typeof value.myCar === "string" ? value.myCar.slice(0, 200) : "",
      geminiKey: typeof value.geminiKey === "string" ? value.geminiKey : "",
      tavilyApiKey:
        typeof value.tavilyApiKey === "string" ? value.tavilyApiKey : "",
      aiProvider,
      apiKeys,
      models,
      customBaseUrl:
        typeof value.customBaseUrl === "string" ? value.customBaseUrl : "",
      provider:
        value.provider === "baza" ||
        value.provider === "nomerauto" ||
        value.provider === "manual" ||
        value.provider === "baza-gai-web"
          ? value.provider
          : "baza-gai-web",
    };
  } catch {
    return { ...defaultSettings };
  }
}
