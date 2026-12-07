// Kontrollerade adresser, december 2026. Kommunerna hämtas från SKR:s öppna data.
import { hamta } from "./arter.js";
export const SKS = "skogsstyrelsen@skogsstyrelsen.se";
export const lst = k => k ? k.replace("-", "") + "@lansstyrelsen.se" : "";
const N = x => x + "@naturskyddsforeningen.se";
const NSF = { norrbotten: N("kansli.norrbotten"), vasterbotten: N("kansli.vasterbotten"), vasternorrland: N("kansli.mitt"), jamtland: N("kansli.mitt"), dalarna: N("kansli.gavledala"), gavleborg: N("kansli.gavledala"),
  orebro: N("kansli.orebro"), varmland: N("varmland"), stockholm: N("skog.stockholmlan"), kronoberg: N("kronoberg"), "vastra-gotaland": N("kansli.vast"), halland: N("kansli.vast") };
export const nsf = k => NSF[k] || N("info");
let minns = {};
export function kommun(p) {
  const kod = String(p.Kommunnr || "").padStart(4, "0"), nyckel = kod + p.Kommun;
  return minns[nyckel] ||= hamta("/api/kommun?" + new URLSearchParams({ kod, namn: p.Kommun || "" })).then(d => d.epost || "", () => { delete minns[nyckel]; return "" });
}
