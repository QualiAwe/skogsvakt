// Skogsvaktens server. Skickar vidare två sorters frågor, och bara de två,
// så att API-nyckeln aldrig lämnar Cloudflare.
const SKOG = "https://geodpags.skogsstyrelsen.se/arcgis/rest/services/Geodataportal/GeodataportalVisaAvverkningsanmalan/MapServer/0/query";
const ARTER = "https://api.artdatabanken.se/species-observation-system/v1/Observations/Search";
const LISTOR = new Set([1, 2, 9, 11, 14, 15, 18]);
const FALT = ["occurrence.occurrenceId", "taxon.id", "taxon.vernacularName", "taxon.scientificName",
  "taxon.attributes.redlistCategory", "event.startDate", "location.decimalLatitude",
  "location.decimalLongitude", "location.coordinateUncertaintyInMeters",
  "identification.uncertainIdentification"];

const fel = (status, text) => Response.json({ fel: text }, { status, headers: { "Cache-Control": "no-store" } });
const iSverige = (lat, lon) => lat > 54 && lat < 70 && lon > 9 && lon < 26;

async function vidare(namn, url, init, maxAge) {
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
  return new Response(r.body, { headers: {
    "Content-Type": "application/json; charset=utf-8", "Cache-Control": `private, max-age=${maxAge}` } });
}

function anmalningar(q) {
  const b = (q.get("bbox") || "").split(",").map(Number), dagar = Number(q.get("dagar"));
  if (b.length !== 4 || !b.every(Number.isFinite) || b[2] - b[0] > 6 || b[3] - b[1] > 3
      || !Number.isInteger(dagar) || dagar < 1 || dagar > 400) return fel(400, "Felaktig fråga.");
  const fran = new Date(Date.now() - dagar * 864e5).toISOString().slice(0, 10);
  const p = new URLSearchParams({
    where: `Inkomdatum >= DATE '${fran}'`, geometry: b.join(","),
    geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326",
    spatialRel: "esriSpatialRelIntersects", geometryPrecision: "6",
    outFields: "OBJECTID,Beteckn,Kommun,Lan,Avverktyp,Andamal,Skogstyp,Inkomdatum,AnmaldHa", f: "geojson" });
  return vidare("Skogsstyrelsen", `${SKOG}?${p}`, {}, 600);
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return new Response("Sidan finns inte", { status: 404 });
    if (request.method !== "GET") return fel(405, "Bara GET.");
    const fran = request.headers.get("Sec-Fetch-Site");
    if (fran && fran !== "same-origin") return fel(403, "Anropet måste komma från Skogsvakten.");
    if (env.GRANS) {
      const { success } = await env.GRANS.limit({ key: request.headers.get("CF-Connecting-IP") || "okänd" });
      if (!success) return fel(429, "Många sökningar på kort tid. Vänta en minut och försök igen.");
    }
    if (url.pathname === "/api/anmalningar") return anmalningar(url.searchParams);
    if (url.pathname === "/api/fynd") return fynd(url.searchParams, env);
    return fel(404, "Finns inte.");
  },
};
