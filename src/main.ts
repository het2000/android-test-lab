import { searchTavily } from "./services/tavilyApi";
import {
  buildOpponentPrompt,
  parseOpponentEstimate,
} from "./services/geminiApi";
import { lookupBazaWeb } from "./services/plateApi";

declare global {
  interface Window {
    carBattleSearchTavily: typeof searchTavily;
    carBattleParseOpponent: typeof parseOpponentEstimate;
    carBattleBuildOpponentPrompt: typeof buildOpponentPrompt;
    carBattleLookupBazaWeb: typeof lookupBazaWeb;
    carBattleLastSearch: {
      provider: "tavily" | "google" | "none";
      sources: string[];
    };
  }
}

window.carBattleSearchTavily = searchTavily;
window.carBattleParseOpponent = parseOpponentEstimate;
window.carBattleBuildOpponentPrompt = buildOpponentPrompt;
window.carBattleLookupBazaWeb = lookupBazaWeb;
window.carBattleLastSearch = { provider: "none", sources: [] };

const app = document.createElement("script");
app.src = "/original-app.js";
app.async = false;
document.body.append(app);
