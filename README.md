# Skogsvakten

*Säg din mening innan det är för sent.*

Skogsvakten visar skog som anmälts för avverkning och vilka rödlistade, skyddade
och naturvårdsarter som har rapporterats där.

- `public/` – webbsidan
- `functions/` – kopplar `/api/` till servern
- `src/worker.js` – servern, hämtar data och håller API-nyckeln hemlig
- `wrangler.jsonc` – inställningar för Cloudflare

## Publicera (Cloudflare Pages)

1. Anslut GitHub-projektet. Framework preset: None. Build command: tomt.
   Build output directory: `public`.
2. **Settings → Variables and Secrets → Add**. Typ **Secret**, namn
   `ARTDATABANKEN_KEY`, värde: din Primary key. Publicera sedan om.

3. Notiser: skapa en **KV**-databas i Cloudflare och lägg in dess id i
   `wrangler.jsonc` som bindningen `VAKT`. `.github/workflows/vakt.yml`
   letar efter nytt två gånger om dagen.

**Lägg aldrig nyckeln i någon fil här.**

## Källor

Avverkningsanmälningar: Skogsstyrelsen (CC0). Artfynd: SLU Artdatabanken.
Skyddad natur: Naturvårdsverket. Kungörelser: länsstyrelserna.
Karta och ortsök: © OpenStreetMaps bidragsgivare, OpenTopoMap och Esri.
