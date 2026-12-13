export type PlateProvider = "baza-gai-web" | "baza" | "nomerauto" | "manual";

export const GEMINI_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
] as const;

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
    return {
      ...defaultSettings,
      ...value,
      myCar: typeof value.myCar === "string" ? value.myCar.slice(0, 200) : "",
      geminiKey: typeof value.geminiKey === "string" ? value.geminiKey : "",
      tavilyApiKey:
        typeof value.tavilyApiKey === "string" ? value.tavilyApiKey : "",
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
