<p align="center"><img src="public/ikon.svg" width="120" alt="Skogsvakts ikon: två granar och en sol"></p>

# Skogsvakt

**Säg din mening innan det är för sent.**

Varje år anmäls tusentals skogar i Sverige för avverkning. När en anmälan har kommit in dröjer det normalt sex veckor innan avverkningen får börja. Under den tiden kan vem som helst lämna uppgifter om vad som lever i skogen, men få vet om det.

Skogsvakt gör det enkelt att hitta skogen, se vad som lever där och kontakta dem som bestämmer. Appen är gratis, kräver inget konto och fungerar i både mobil och dator.

**Öppna appen: [skogsvakt.pages.dev](https://skogsvakt.pages.dev)**

## Så fungerar det

1. **Hitta.** Kartan visar skog som är anmäld för avverkning (rött) eller samråd (gult), och ungefär hur många dagar som är kvar.
2. **Se.** Tryck på en yta för att se vilka arter som har rapporterats där, och om skogen är utpekad som värdefull.
3. **Säg ifrån.** Appen skriver mejlet och gör en artlista som PDF. Du läser, lägger till bilagan och skickar från din egen e-post.

## Funktioner

### Kartan
- Avverkningsanmälningar och skogliga samråd i hela landet
- Vanlig karta, terrängkarta och flygfoto
- Kartlager för bland annat nyckelbiotoper, kontinuitetsskog, sumpskog, naturreservat och Natura 2000
- Filter som bara visar ärenden som rör den skog du valt

### Arterna
- Rödlistade, fridlysta och andra naturvårdsarter, med de nyaste fynden först
- Alla fynd som punkter på kartan
- Bara fynd med en noggrannhet på 50 meter eller bättre räknas som säkra. Resten blir en letlista inför ett skogsbesök
- Märkning av vilka arter som har starkast skydd mot skogsbruk

### Breven
- **Mejla alla:** Skogsstyrelsen, länsstyrelsen, kommunen och Naturskyddsföreningen i samma mejl
- Brev till politiker och skogsbolag
- Begäran om att få ut handlingarna
- Utkast till överklagande
- Yttranden över vägar, detaljplaner och andra byggen

### Bevakningen
- Välj upp till åtta kommuner. Appen letar efter samråd som rör skog hos kommunen, Trafikverket och länsstyrelsen
- Vakta en punkt eller rita ett eget område
- Notiser i telefonen (kräver att de slås på, se [Notiser](#notiser))

## Viktigt att veta

- **Att en art saknas betyder inte att den inte finns.** Ofta har ingen letat. Skyddsklassade arter, som vissa rovfåglar, visas aldrig.
- **Datumen är ungefärliga.** Väntetiden börjar först när anmälan är komplett, och reglerna ändras den 1 januari 2027.
- **Samråd kan missas eller feltolkas,** eftersom kommunernas webbplatser läses automatiskt. Kontrollera alltid underlaget.
- **Skogsvakt ger inte juridisk rådgivning.** Låt någon kunnig läsa ett överklagande innan det skickas.
- **Var saklig.** Skriv om skogen, inte om markägaren som person. Följ allemansrätten när du letar arter.

## Integritet

- Inga konton, kakor eller besöksstatistik.
- Dina val sparas i din egen webbläsare.
- Breven skickas från din egen mejlapp och passerar aldrig Skogsvakt.
- Om du slår på notiser sparas områdena du vaktar på servern, utan namn eller e-post. De tas bort när du stänger av.
- Kartbilder, typsnitt och ortsök hämtas från andra tjänster, som då ser din IP-adress.

Tänk på att brev till myndigheter oftast blir offentliga, även ditt namn.

## Datakällor

| Källa | Vad |
|---|---|
| [Skogsstyrelsen](https://www.skogsstyrelsen.se/) | Avverkningsanmälningar, samråd och skogens naturvärden |
| [SLU Artdatabanken](https://www.slu.se/artdatabanken/) | Artfynd, rödlistan och listor över skyddade arter |
| [Naturvårdsverket](https://www.naturvardsverket.se/) | Naturreservat, Natura 2000 och kontinuitetsskog |
| [Länsstyrelserna](https://www.lansstyrelsen.se/) | Kungörelser |
| [Trafikverket](https://www.trafikverket.se/) och kommunerna | Samråd om byggen |
| [SKR](https://skr.se/) | Kommunernas adresser |
| [OpenStreetMap](https://www.openstreetmap.org/copyright), [OpenTopoMap](https://opentopomap.org/) och Esri | Kartor, ortsök och flygfoto |

## För utvecklare

Skogsvakt är vanlig HTML, CSS och JavaScript utan byggsteg. Den körs på Cloudflare Pages. Servern behövs för att hålla API-nyckeln hemlig och hämta data från andra webbplatser.

```
public/              Webbappen
  app.js             Karta, vyer och knappar
  arter.js           Hämtar fynd och gör artlistan
  juridik.js         Hur starkt skydd varje art ger
  lager.js           Kartlager för skogens värden
  mejl.js            Alla brev
  bilaga.js          Gör PDF-bilagan
  adresser.js        Mottagarnas adresser
  sw.js              Visar notiser
src/                 Servern
  worker.js          Tar emot alla anrop till /api/
  bygge.js           Letar samråd hos Trafikverket och kommuner
  vakt.js            Vaktade områden och notiser
functions/           Kopplar /api/ till servern
.github/workflows/   Letar efter nytt två gånger om dagen
wrangler.jsonc       Inställningar för Cloudflare
```

### Publicera en egen version

1. **Skaffa en nyckel** på [api-portal.artdatabanken.se](https://api-portal.artdatabanken.se/). Prenumerera på *Species Observations – multiple data resources*.
2. **Skapa ett Pages-projekt** i Cloudflare från det här GitHub-projektet:

   | Inställning | Värde |
   |---|---|
   | Framework preset | None |
   | Build command | *tomt* |
   | Build output directory | `public` |

3. **Lägg in nyckeln** under *Settings → Variables and Secrets*. Typ: **Secret**. Namn: `ARTDATABANKEN_KEY`.
4. **Publicera om,** annars märks inte nyckeln.

> [!WARNING]
> Lägg aldrig nyckeln i en fil här. Allt på GitHub kan bli synligt för andra.

### Notiser

Notiser är avstängda tills en databas är kopplad:

1. Skapa en **KV**-databas i Cloudflare.
2. Lägg till den i `wrangler.jsonc`, med databasens eget id:

   ```jsonc
   "kv_namespaces": [{ "binding": "VAKT", "id": "databasens-id" }]
   ```

3. Kontrollera att adressen i `.github/workflows/vakt.yml` är din egen.

GitHub kan pausa schemat om projektet inte har ändrats på 60 dagar. Slå då på det igen under fliken *Actions*.

### Juridiken åldras

`public/juridik.js` bygger på artskyddsförordningen som den såg ut i december 2026. När reglerna ändras behöver den filen och breven i `public/mejl.js` uppdateras.

## Hjälp till

Alla kan bidra, även utan att programmera:

- **Hittat ett fel?** Skriv en rad under *Issues*. Berätta gärna vilken kommun eller vilket ärende det gäller.
- **Missar appen samråd i din kommun?** Skicka en länk till kommunens sida för pågående detaljplaner.
- **Kan du miljörätt?** Läs gärna igenom breven i `public/mejl.js`.

Det viktigaste du kan göra är ändå att gå ut i skogen, leta arter och rapportera dem i [Artportalen](https://www.artportalen.se/).
