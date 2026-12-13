import { buildTavilyQuery, searchTavily } from "./services/tavilyApi";
import {
  applyOpponentVariant,
  buildOpponentPrompt,
  hasTwoPedalDifference,
  parseOpponentEstimate,
} from "./services/geminiApi";
import { lookupBazaWeb } from "./services/plateApi";
import { callLLM } from "./services/llmApi";

declare global {
  interface Window {
    carBattleSearchTavily: typeof searchTavily;
    carBattleParseOpponent: typeof parseOpponentEstimate;
    carBattleApplyOpponentVariant: typeof applyOpponentVariant;
    carBattleHasTwoPedalDifference: typeof hasTwoPedalDifference;
    carBattleBuildTavilyQuery: typeof buildTavilyQuery;
    carBattleBuildOpponentPrompt: typeof buildOpponentPrompt;
    carBattleLookupBazaWeb: typeof lookupBazaWeb;
    carBattleCallLLM: typeof callLLM;
    carBattleLastSearch: {
      provider: "tavily" | "google" | "none";
      sources: string[];
    };
  }
}

window.carBattleSearchTavily = searchTavily;
window.carBattleParseOpponent = parseOpponentEstimate;
window.carBattleApplyOpponentVariant = applyOpponentVariant;
window.carBattleHasTwoPedalDifference = hasTwoPedalDifference;
window.carBattleBuildTavilyQuery = buildTavilyQuery;
window.carBattleBuildOpponentPrompt = buildOpponentPrompt;
window.carBattleLookupBazaWeb = lookupBazaWeb;
window.carBattleCallLLM = callLLM;
window.carBattleLastSearch = { provider: "none", sources: [] };

const app = document.createElement("script");
app.src = "/original-app.js";
app.async = false;
document.body.append(app);
