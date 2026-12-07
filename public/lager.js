// Kartlager för skogens värden. Varje lager hämtas som en genomskinlig bild.
// Samma bild används för att visa lagret och för att se vilka ytor det rör.
import { ringarna, omrade } from "./arter.js";

export const LAGER = [
  ["Gammal och värdefull skog", [
    ["nyckelbiotop", "Nyckelbiotoper", "Skog med mycket höga naturvärden"],
    ["bolag", "Skogsbolagens nyckelbiotoper", "Utpekade av storskogsbruket"],
    ["naturvarde", "Objekt med naturvärden", "Höga värden, men inte nyckelbiotop"],
    ["kskog", "Kontinuitetsskog", "Trolig naturskog, aldrig kalhuggen. Finns bara för norra Sverige"],
    ["sumpskog", "Sumpskog", "Blöt skog, ofta artrik"]]],
  ["Skyddad natur", [
    ["reservat", "Naturreservat och nationalparker", ""],
    ["natura2000", "Natura 2000", "Skyddad enligt EU:s regler"],
    ["biotopskydd", "Biotopskyddsområden", "Små skyddade skogar"],
    ["avtal", "Naturvårdsavtal", "Frivilligt skydd med tidsgräns"]]]];
export const NAMN = Object.fromEntries(LAGER.flatMap(g => g[1].map(l => [l[0], l[1]])));

const R = 6378137;
export const merc = (lon, lat) => [R * lon * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];

export async function bild(id, [v, s, o, n], bredd, hojd) {
  const r = await fetch("/api/lager?" + new URLSearchParams({ id, bbox: [v, s, o, n].map(x => x.toFixed(1)).join(","), b: bredd, h: hojd }));
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).fel || "Lagret kunde inte hämtas.");
  const blob = await r.blob(), bm = await createImageBitmap(blob);
  const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext("2d");
  x.drawImage(bm, 0, 0);
  const d = x.getImageData(0, 0, bm.width, bm.height).data;
  return { blob, w: bm.width, h: bm.height, box: [v, s, o, n],
    fylld(px, py) {   // synlig och inte vit
      const i = (py * bm.width + px) * 4;
      return d[i + 3] > 40 && !(d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245);
    } };
}

// Andel av ytan som täcks av lagret, 0 till 1
export function andel(b, geometri) {
  const [v, s, o, n] = b.box, ringar = ringarna(geometri).map(r => r.map(([lo, la]) => {
    const [x, y] = merc(lo, la); return [(x - v) / (o - v) * b.w, (n - y) / (n - s) * b.h] }));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, alla = 0, traff = 0;
  for (const [x, y] of ringar.flat()) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(b.h - 1, y1); y++) {
    const my = y + .5, kors = [];
    for (const r of ringar) for (let i = 1; i < r.length; i++) {
      const [ax, ay] = r[i - 1], [bx, by] = r[i];
      if ((ay > my) !== (by > my)) kors.push((bx - ax) * (my - ay) / (by - ay) + ax);
    }
    kors.sort((p, q) => p - q);
    for (let i = 0; i + 1 < kors.length; i += 2)
      for (let x = Math.max(0, Math.round(kors[i])); x < Math.min(b.w, Math.round(kors[i + 1])); x++) { alla++; if (b.fylld(x, y)) traff++ }
  }
  if (!alla) {   // ytan är mindre än en bildpunkt
    const x = Math.floor((x0 + x1) / 2), y = Math.floor((y0 + y1) / 2);
    return x >= 0 && y >= 0 && x < b.w && y < b.h && b.fylld(x, y) ? 1 : 0;
  }
  return traff / alla;
}

// Vilka lager överlappar, eller ligger inom 100 m från, ett område?
export async function varden(geometri) {
  const o = omrade(geometri), k = 1 / Math.cos(o.lat * Math.PI / 180), m = 130 * k;
  const [x0, y0] = merc(o.v, o.s), [x1, y1] = merc(o.o, o.n), box = [x0 - m, y0 - m, x1 + m, y1 + m];
  const bw = box[2] - box[0], bh = box[3] - box[1], sk = 320 / Math.max(bw, bh);
  const w = Math.max(32, Math.round(bw * sk)), h = Math.max(32, Math.round(bh * sk)), fel = [];
  const svar = await Promise.all(Object.keys(NAMN).map(async id => {
    try {
      const b = await bild(id, box, w, h), del = andel(b, geometri);
      if (del >= .03) return { id, inne: true, del };
      for (let y = 0; y < b.h; y += 2) for (let x = 0; x < b.w; x += 2) if (b.fylld(x, y)) {
        const lon = (box[0] + (x + .5) / b.w * bw) / R * 180 / Math.PI, lat = Math.atan(Math.sinh((box[3] - (y + .5) / b.h * bh) / R)) * 180 / Math.PI;
        if (o.avstand(lat, lon) <= 100) return { id, inne: false };
      }
    } catch { fel.push(NAMN[id]) }
  }));
  return { rader: svar.filter(Boolean), fel };
}
