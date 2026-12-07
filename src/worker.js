// Skogsvaktens server. Skickar bara vidare de frågor som finns här,
// så att API-nyckeln aldrig lämnar Cloudflare.
import { vakt } from "./vakt.js";
import { bygge, oppnaKommun, kommuner, kommunsida } from "./bygge.js";

const SKS = "https://geodpags.skogsstyrelsen.se/arcgis/rest/services/Geodataportal/GeodataportalVisa";
const NV = "https://geodata.naturvardsverket.se/";
// Kartlager: Skogsstyrelsens tjänst, eller [adress, lager] hos Naturvårdsverket
const LAGER = {
  nyckelbiotop: "Nyckelbiotop", bolag: "Skogsbruknyckelbiotop", naturvarde: "Objektnaturvarde",
  sumpskog: "Sumpskog", biotopskydd: "Biotopskydd", avtal: "Naturvardsavtal",
  kskog: ["planeringsunderlag_o_strategier/wms", "Sannolikt_och_potentiell_kontinuitetsskog"],
  reservat: ["naturvardsregistret/wms", "Naturreservat,Naturreservat_kommunalt,Nationalpark"],
  natura2000: ["n2000/wms", "Habitatdirektivet,Fageldirektivet"] };
const NYP = "om-oss/nyheter-och-press/kungorelser.html";
const LAN = { blekinge: NYP, dalarna: "om-oss/om-lansstyrelsen-i-dalarnas-lan/kungorelser.html", gotland: NYP,
  gavleborg: NYP, halland: NYP, jamtland: NYP, jonkoping: NYP, kalmar: NYP, kronoberg: NYP,
  norrbotten: "om-oss/om-lansstyrelsen-i-norrbottens-lan/kungorelser.html", skane: NYP,
  stockholm: "om-oss/om-lansstyrelsen-stockholm/kungorelser.html", sodermanland: NYP, uppsala: "om-oss/kungorelser.html",
  varmland: NYP, vasterbotten: "om-oss/om-lansstyrelsen-i-vasterbottens-lan/kungorelser-och-delgivningar.html",
  vasternorrland: NYP, vastmanland: NYP, "vastra-gotaland": NYP, orebro: "om-oss/om-lansstyrelsen-i-orebro-lan/kungorelser.html",
  ostergotland: "om-oss/nyheter-och-press/kungorelser-och-delgivningar.html" };
const ARTER = "https://api.artdatabanken.se/species-observation-system/v1/Observations/Search";
const LISTOR = new Set([1, 2, 9, 11, 14, 15, 18]);
const FALT = ["occurrence.occurrenceId", "taxon.id", "taxon.vernacularName", "taxon.scientificName",
  "taxon.attributes.redlistCategory", "taxon.attributes.organismGroup", "event.startDate", "location.decimalLatitude",
  "location.decimalLongitude", "location.coordinateUncertaintyInMeters",
  "identification.uncertainIdentification"];

const fel = (status, text) => Response.json({ fel: text }, { status, headers: { "Cache-Control": "no-store" } });
const iSverige = (lat, lon) => lat > 54 && lat < 70 && lon > 9 && lon < 26;

async function vidare(namn, url, init, maxAge, bild) {
  let r;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(45000) });
  } catch {
    return fel(502, `${namn} svarar inte just nu.`);
  }
  if (!r.ok) {
    console.error(namn, r.status, (await r.text()).slice(0, 500));
    return fel(502, r.status === 401 || r.status === 403
      ? `${namn} nekade åtkomst (fel ${r.status}). Kontrollera nyckeln i Cloudflare.`
      : `${namn} gav fel ${r.status}.`);
  }
  if (bild && !(r.headers.get("Content-Type") || "").startsWith("image/")) return fel(502, `${namn} skickade ingen bild.`);
  return new Response(r.body, { headers: {
    "Content-Type": bild ? "image/png" : "application/json; charset=utf-8", "Cache-Control": `private, max-age=${maxAge}` } });
}

function anmalningar(q, samrad) {
  const typ = Number(q.get("typ"));
  if (samrad && ![0, 1, 2].includes(typ)) return fel(400, "Felaktig fråga.");
  const b = (q.get("bbox") || "").split(",").map(Number), dagar = Number(q.get("dagar"));
  if (b.length !== 4 || !b.every(Number.isFinite) || b[2] - b[0] > 6 || b[3] - b[1] > 3
      || !Number.isInteger(dagar) || dagar < 1 || dagar > 400) return fel(400, "Felaktig fråga.");
  const fran = new Date(Date.now() - dagar * 864e5).toISOString().slice(0, 10);
  const p = new URLSearchParams({
    where: `Inkomdatum >= DATE '${fran}'`, geometry: b.join(","),
    geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326",
    spatialRel: "esriSpatialRelIntersects", geometryPrecision: "6",
    outFields: samrad ? "Beteckn,Kommun,Kommunnr,Lan,Status,Inkomdatum,AnmaldHa,SkogsTyp,Samradsatgard"
      : "Beteckn,Kommun,Kommunnr,Lan,Avverktyp,Andamal,Skogstyp,Inkomdatum,AnmaldHa", f: "geojson" });
  return vidare("Skogsstyrelsen", `${SKS}${samrad ? "Samrad/MapServer/" + typ : "Avverkningsanmalan/MapServer/0"}/query?${p}`, {}, 600);
}

function fynd(q, env) {
  const [lat, lon, radie, skip, lista] = ["lat", "lon", "radie", "skip", "lista"].map(n => Number(q.get(n) || 0));
  if (!iSverige(lat, lon) || !(radie >= 1 && radie <= 5200) || !Number.isInteger(skip) || skip < 0 || skip > 9000
      || (lista && !LISTOR.has(lista))) return fel(400, "Felaktig fråga, eller ett för stort område.");
  if (!env.ARTDATABANKEN_KEY) return fel(503, "Nyckeln till Artdatabanken är inte inlagd i Cloudflare än.");
  const kropp = {
    geographics: { geometries: [{ type: "point", coordinates: [lon, lat] }],
      maxDistanceFromPoint: radie, considerObservationAccuracy: true, maxAccuracy: 1000 },
    occurrenceStatus: "present",
    output: { fields: lista ? ["occurrence.occurrenceId", "taxon.id"] : FALT } };
  if (lista) kropp.taxon = { taxonListIds: [lista], taxonListOperator: "Merge" };
  return vidare("Artdatabanken", `${ARTER}?skip=${skip}&take=1000`, {
    method: "POST", body: JSON.stringify(kropp), headers: {
      "Content-Type": "application/json", "X-Requesting-System": "Skogsvakten",
      "Ocp-Apim-Subscription-Key": env.ARTDATABANKEN_KEY.trim() } }, 3600);
}

function lager(q) {
  const id = q.get("id"), b = (q.get("bbox") || "").split(",").map(Number), [w, h] = [Number(q.get("b")), Number(q.get("h"))];
  if (!Object.hasOwn(LAGER, id) || b.length !== 4 || !b.every(Number.isFinite) || b[2] <= b[0] || b[3] <= b[1]
      || b[2] - b[0] > 6e5 || b[3] - b[1] > 6e5 || ![w, h].every(n => Number.isInteger(n) && n >= 16 && n <= 1600)) return fel(400, "Felaktig fråga.");
  const l = LAGER[id], bbox = b.join(",");
  if (typeof l === "string") return vidare("Skogsstyrelsen", `${SKS}${l}/MapServer/export?` + new URLSearchParams({
    bbox, bboxSR: "3857", imageSR: "3857", size: `${w},${h}`, format: "png32", transparent: "true", f: "image" }), {}, 86400, true);
  return vidare("Naturvårdsverket", `${NV}${l[0]}?` + new URLSearchParams({ service: "WMS", version: "1.3.0", request: "GetMap",
    layers: l[1], styles: "", crs: "EPSG:3857", bbox, width: w, height: h, format: "image/png", transparent: "TRUE" }), {}, 86400, true);
}

const ren = t => t.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<[^>]*>/g, " ")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff))).replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// Antal nya skogsärenden i en kommun
async function kommunskog(q) {
  const kod = q.get("kod") || "";
  if (!/^\d{4}$/.test(kod)) return fel(400, "Felaktig fråga.");
  const fran = new Date(Date.now() - 42 * 864e5).toISOString().slice(0, 10);
  const antal = async t => { const r = await fetch(`${SKS}${t}/query?` + new URLSearchParams({ where: `Kommunnr IN ('${kod}','${+kod}') AND Inkomdatum >= DATE '${fran}'`, returnCountOnly: "true", f: "json" }), { signal: AbortSignal.timeout(20000) });
    const d = await r.json(); if (!r.ok || typeof d.count !== "number") throw new Error(JSON.stringify(d).slice(0, 200)); return d.count };
  try {
    const [avv, ...sam] = await Promise.all(["Avverkningsanmalan/MapServer/0", "Samrad/MapServer/0", "Samrad/MapServer/1", "Samrad/MapServer/2"].map(antal));
    return Response.json({ avv, sam: sam.reduce((a, b) => a + b, 0) }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (e) { console.error("kommunskog", String(e)); return fel(502, "Skogsstyrelsen svarar inte.") }
}

// Kommunens officiella e-post, ur SKR:s öppna data
async function kommun(q) {
  const kod = q.get("kod") || "", namn = (q.get("namn") || "").toLowerCase().slice(0, 60);
  try {
    const alla = await kommuner(), start = x => x.namn.toLowerCase();
    const k = alla.find(x => x.kod === kod) || (namn && (alla.find(x => start(x).startsWith(namn + " ")) || alla.find(x => start(x).startsWith(namn + "s "))));
    const epost = k?.epost || "";
    return Response.json({ namn: k?.namn || "", epost: /^[^\s@?&]+@[^\s@?&]+$/.test(epost) ? epost : "" }, { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch (e) { console.error("kommun", String(e)); return fel(502, "Kommunens adress kunde inte hämtas.") }
}

// Länsstyrelsernas kungörelser: leta upp sidans RSS-flöde och läs det
async function kungorelser(lan) {
  if (!Object.hasOwn(LAN, lan)) return fel(400, "Okänt län.");
  const sida = `https://www.lansstyrelsen.se/${lan}/${LAN[lan]}`, svar = (poster, hittad) => Response.json(
    { sida: hittad ? sida : `https://www.lansstyrelsen.se/${lan}`, hittad, poster }, { headers: { "Cache-Control": "public, max-age=1800" } });
  const las = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(r.status); return r.text() };
  try {
    const m = (await las(sida)).match(/href="([^"]*getnews[^"]*rss[^"]*)"/i);
    if (!m) return svar([], true);
    const u = new URL(m[1].replace(/&amp;/g, "&"), sida);
    if (u.hostname !== "www.lansstyrelsen.se") return svar([], true);
    const poster = [...(await las(u)).matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)].slice(0, 40).map(([, x]) => {
      const f = t => ren((x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [, ""])[1]);
      return { titel: f("title"), text: f("description").slice(0, 600), lank: f("link").replace(/^http:/, "https:"), datum: f("pubDate") };
    }).filter(p => p.lank.startsWith("https://www.lansstyrelsen.se/"));
    return svar(poster, true);
  } catch (e) { console.error("kungörelser", lan, String(e)); return svar([], false) }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return new Response("Sidan finns inte", { status: 404 });
    const iVakt = url.pathname.startsWith("/api/vakt/");
    if (request.method !== "GET" && !(iVakt && request.method === "POST")) return fel(405, "Bara GET.");
    const fran = request.headers.get("Sec-Fetch-Site");
    if (fran && fran !== "same-origin") return fel(403, "Anropet måste komma från Skogsvakten.");
    if (env.GRANS) {
      const { success } = await env.GRANS.limit({ key: request.headers.get("CF-Connecting-IP") || "okänd" });
      if (!success) return fel(429, "Många sökningar på kort tid. Vänta en minut och försök igen.");
    }
    if (iVakt) return vakt(url.pathname.slice(10), request, env, { SKS, LAN,
      kungor: async lan => { const d = await (await kungorelser(lan)).json(); return [...(d.hittad ? d.poster : []), ...await oppnaKommun(lan)] } });
    if (url.pathname === "/api/anmalningar") return anmalningar(url.searchParams);
    if (url.pathname === "/api/samrad") return anmalningar(url.searchParams, true);
    if (url.pathname === "/api/kommuner") try { return Response.json((await kommuner()).map(({ kod, namn }) => ({ kod, namn })), { headers: { "Cache-Control": "public, max-age=86400" } }) } catch { return fel(502, "Listan över kommuner kunde inte hämtas.") }
    if (url.pathname === "/api/kommunsida") return kommunsida(url.searchParams);
    if (url.pathname === "/api/kommunskog") return kommunskog(url.searchParams);
    if (url.pathname === "/api/bygge") return bygge(url.searchParams);
    if (url.pathname === "/api/kommun") return kommun(url.searchParams);
    if (url.pathname === "/api/lager") return lager(url.searchParams);
    if (url.pathname === "/api/kungorelser") return kungorelser(url.searchParams.get("lan"));
    if (url.pathname === "/api/fynd") return fynd(url.searchParams, env);
    return fel(404, "Finns inte.");
  },
};
