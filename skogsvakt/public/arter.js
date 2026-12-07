// Hämtar artfynd för ett område och gör en artlista.
import { skydd } from "./juridik.js";
export const BUFFERT = 200, SAKER = 50;   // meter
const RODLISTA = ["RE", "CR", "EN", "VU", "NT", "DD"];
const LISTOR = [[1, "skydd", "Fridlyst"], [11, "skydd", "Habitatdirektivet bil. 4"],
  [15, "skydd", "Fågeldirektivet bil. 1"], [14, "nv", "Prioriterad fågel"],
  [9, "nv", "Habitatdirektivet bil. 2"], [18, "nv", "Naturvårdsart"], [2, "nv", "Signalart"]];

export async function hamta(url) {
  const r = await fetch(url);
  let d; try { d = await r.json() } catch { throw new Error("Oväntat svar från servern. Försök igen.") }
  if (!r.ok) throw new Error(d.fel || "Något gick fel.");
  if (d.error) throw new Error("Skogsstyrelsens karttjänst gav fel: " + (d.error.message || d.error.code));
  return d;
}

export const ringarna = g => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).flat();

export function omrade(g) {
  const ringar = ringarna(g);
  let v = Infinity, s = Infinity, o = -Infinity, n = -Infinity;
  for (const [x, y] of ringar.flat()) { v = Math.min(v, x); o = Math.max(o, x); s = Math.min(s, y); n = Math.max(n, y) }
  const lon = (v + o) / 2, lat = (s + n) / 2, k = 111320 * Math.cos(lat * Math.PI / 180);
  const meter = (x, y) => [(x - lon) * k, (y - lat) * 111320];
  const m = ringar.map(r => r.map(p => meter(p[0], p[1])));
  return { lat, lon, v, s, o, n, radie: m.flat().reduce((a, p) => Math.max(a, Math.hypot(...p)), 0),
    avstand(la, lo) {   // meter till gränsen, negativt inne i området
      const [x, y] = meter(lo, la); let inne = false, kort = Infinity;
      for (const r of m) for (let i = 1; i < r.length; i++) {
        const [x1, y1] = r[i - 1], [x2, y2] = r[i], dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
        if ((y1 > y) !== (y2 > y) && x < dx * (y - y1) / dy + x1) inne = !inne;
        const t = l ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l)) : 0;
        kort = Math.min(kort, Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
      }
      return inne ? -kort : kort;
    } };
}

// 0 = säkert i området, 1 = säkert strax utanför, 2 = ledtråd (osäker plats), null = för långt bort
function lage(a, u) {
  if (u != null && u <= SAKER) return a <= 0 ? 0 : a <= BUFFERT ? 1 : null;
  return a <= Math.max(BUFFERT, u || 0) ? 2 : null;
}

async function sok(o, lista) {
  const q = new URLSearchParams({ v: 2, lat: o.lat.toFixed(6), lon: o.lon.toFixed(6), radie: Math.ceil(o.radie + BUFFERT) });
  if (lista) q.set("lista", lista);
  const alla = new Map(); let total = 0;
  for (let skip = 0; skip <= 9000; skip += 1000) {
    q.set("skip", skip);
    const d = await hamta("/api/fynd?" + q), sida = d.records || [];
    total = d.totalCount || 0;
    sida.forEach((r, i) => alla.set(r.occurrence?.occurrenceId ?? `${skip}:${i}`, r));
    if (!sida.length || skip + 1000 >= total) break;
  }
  return { rader: [...alla.values()], total };
}

export async function artlista(geometri) {
  const o = omrade(geometri), varningar = [], medlem = new Map();
  const { rader, total } = await sok(o);
  if (rader.length < total) varningar.push(`Bara ${rader.length} av ${total} fynd kunde hämtas.`);
  const ko = rader.length ? [...LISTOR] : [];
  await Promise.all([1, 2, 3].map(async () => {
    for (let l; (l = ko.shift());) try {
      const s = await sok(o, l[0]);
      if (s.total === total && total > 50) throw new Error("listan filtrerade inte svaret.");
      medlem.set(l[0], new Set(s.rader.map(r => r.taxon?.id)));
    } catch (e) { varningar.push(`Märkningen ”${l[2]}” saknas: ${e.message}`) }
  }));
  const arter = new Map();
  for (const r of rader) {
    const t = r.taxon || {}, l = r.location || {}, u = l.coordinateUncertaintyInMeters ?? null;
    if (t.id == null || l.decimalLatitude == null || l.decimalLongitude == null) continue;
    const avst = o.avstand(l.decimalLatitude, l.decimalLongitude), kat = lage(avst, u);
    if (kat === null) continue;
    const rl = (t.attributes?.redlistCategory || "").slice(0, 2).toUpperCase();
    let a = arter.get(t.id);
    if (!a) arter.set(t.id, a = { id: t.id, namn: t.vernacularName || t.scientificName || "?", vet: t.scientificName || "",
      rl: RODLISTA.includes(rl) ? rl : "", grupp: t.attributes?.organismGroup || "Övrigt", kat: 9, fynd: [] });
    a.kat = Math.min(a.kat, kat);
    a.fynd.push({ kat, avst, osak: u, lat: l.decimalLatitude, lon: l.decimalLongitude, datum: (r.event?.startDate || "").slice(0, 10),
      osakerArt: !!r.identification?.uncertainIdentification, ap: /artportalen.*?(\d+)$/i.exec(r.occurrence?.occurrenceId || "")?.[1] });
  }
  const i = new Date().getFullYear() - 10;
  for (const a of arter.values()) {
    for (const typ of ["skydd", "nv"]) a[typ] = LISTOR.filter(l => l[1] === typ && medlem.get(l[0])?.has(a.id)).map(l => l[2]);
    a.fynd.sort((x, y) => x.kat - y.kat || y.datum.localeCompare(x.datum));
    a.bast = a.fynd[0];   // nyaste fyndet med säkrast läge
    a.gammalt = (parseInt(a.bast.datum, 10) || 0) < i;
    a.jur = skydd(a);
    a.viktig = a.jur.styrka > 0;   // vanliga fåglar är fridlysta men räknas inte hit
  }
  return { varningar, arter: [...arter.values()].sort((a, b) =>
    b.bast.datum.localeCompare(a.bast.datum) || a.namn.localeCompare(b.namn, "sv")) };
}
