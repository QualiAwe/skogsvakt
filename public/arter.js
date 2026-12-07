// Hämtar fynd för ett område och gör en artlista.
const BUFFERT = 200, GAMMALT = 10, RODLISTA = ["RE", "CR", "EN", "VU", "NT", "DD"];
const LISTOR = [[1, "skydd", "Fridlyst"], [11, "skydd", "Habitatdirektivet bil. 4"],
  [15, "skydd", "Fågeldirektivet bil. 1"], [14, "nv", "Prioriterad fågel"],
  [9, "nv", "Habitatdirektivet bil. 2"], [18, "nv", "Naturvårdsart (Skogsstyrelsen)"], [2, "nv", "Signalart"]];

export async function hamta(url) {
  const r = await fetch(url);
  let d; try { d = await r.json() } catch { throw new Error("Oväntat svar från servern. Försök igen.") }
  if (!r.ok) throw new Error(d.fel || "Något gick fel.");
  if (d.error) throw new Error("Skogsstyrelsens karttjänst gav fel: " + (d.error.message || d.error.code));
  return d;
}

export function omrade(g) {
  const ringar = (g.type === "Polygon" ? [g.coordinates] : g.coordinates).flat();
  let v = Infinity, s = Infinity, o = -Infinity, n = -Infinity;
  for (const [x, y] of ringar.flat()) { v = Math.min(v, x); o = Math.max(o, x); s = Math.min(s, y); n = Math.max(n, y) }
  const lon = (v + o) / 2, lat = (s + n) / 2, k = 111320 * Math.cos(lat * Math.PI / 180);
  const meter = (x, y) => [(x - lon) * k, (y - lat) * 111320];
  const m = ringar.map(r => r.map(p => meter(p[0], p[1])));
  return { lat, lon, radie: Math.max(...m.flat().map(p => Math.hypot(...p))),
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

function plats(a, u) {
  if (a <= 0) return u != null && u <= Math.max(50, -a) ? [0, "I området"] : [1, "Möjligen i området"];
  if (u > 50 && a <= u) return [1, "Möjligen i området"];
  return a <= BUFFERT ? [2, `${Math.max(1, Math.round(a))} m utanför`] : null;
}

async function sok(o, lista) {
  const q = new URLSearchParams({ lat: o.lat.toFixed(6), lon: o.lon.toFixed(6), radie: Math.ceil(o.radie + BUFFERT) });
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
    const p = plats(o.avstand(l.decimalLatitude, l.decimalLongitude), u);
    if (!p) continue;
    const ar = parseInt(r.event?.startDate, 10) || 0, rl = (t.attributes?.redlistCategory || "").slice(0, 2).toUpperCase();
    let a = arter.get(t.id);
    if (!a) arter.set(t.id, a = { id: t.id, namn: t.vernacularName || t.scientificName || "?", vet: t.scientificName || "",
      rl: RODLISTA.includes(rl) ? rl : "", antal: 0, saker: false, ordning: 9, ar: 0 });
    a.antal++;
    if (!r.identification?.uncertainIdentification) a.saker = true;
    if (p[0] < a.ordning || (p[0] === a.ordning && ar > a.ar)) Object.assign(a, { ordning: p[0], plats: p[1], ar, osak: u });
  }
  const i = new Date().getFullYear() - GAMMALT, rang = a => a.rl ? RODLISTA.indexOf(a.rl) : 9;
  for (const a of arter.values()) {
    for (const typ of ["skydd", "nv"]) a[typ] = LISTOR.filter(l => l[1] === typ && medlem.get(l[0])?.has(a.id)).map(l => l[2]);
    a.gammalt = a.ar < i; a.viktig = !!(a.rl || a.skydd.length || a.nv.length);
  }
  return { varningar, buffert: BUFFERT, arter: [...arter.values()].sort((a, b) => b.viktig - a.viktig || a.ordning - b.ordning
    || a.gammalt - b.gammalt || rang(a) - rang(b) || a.namn.localeCompare(b.namn, "sv")) };
}
