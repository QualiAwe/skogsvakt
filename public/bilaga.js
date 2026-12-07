// Gör en PDF med artlista och underlag, direkt i webbläsaren.
const BYT = { "–": "\x96", "—": "\x97", "’": "\x92", "‘": "\x91", "”": "\x94", "“": "\x93", "•": "\x95", "…": "\x85", "€": "\x80", "š": "\x9a", "ž": "\x9e" };
const koda = s => [...s.normalize("NFC")].map(c => BYT[c] || (c.charCodeAt(0) < 256 ? c : "?")).join("");
const hex = s => "<" + [...koda(s)].map(c => c.charCodeAt(0).toString(16).padStart(2, "0")).join("") + ">";

// rader: [text, { stl, fet, fore, in }]
export function pdf(rader, fot) {
  const B = 595, H = 842, M = 56, sidor = [[]], x = document.createElement("canvas").getContext("2d");
  let y = H - M;
  for (const [text, o = {}] of rader) {
    const st = o.stl || 10.5, hojd = st * 1.36, vx = M + (o.in || 0);
    x.font = `${o.fet ? "bold " : ""}${st}px Helvetica, Arial, sans-serif`;
    const ut = []; let rad = "";
    for (const ord of text.split(/\s+/)) { const ny = rad ? rad + " " + ord : ord; if (rad && x.measureText(ny).width > B - M - vx - 6) { ut.push(rad); rad = ord } else rad = ny }
    ut.push(rad);
    y -= o.fore || 0;
    if (y - hojd * (ut.length + (o.fet ? 2 : 0)) < M + 14 && y < H - M - 60) { sidor.push([]); y = H - M }
    for (const r of ut) {
      if (y - hojd < M + 14) { sidor.push([]); y = H - M }
      y -= hojd; sidor.at(-1).push(`BT /F${o.fet ? 2 : 1} ${st} Tf ${vx} ${y.toFixed(1)} Td ${hex(r)} Tj ET`);
    }
  }
  const obj = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${sidor.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] /Count ${sidor.length} >>`,
    ...["Helvetica", "Helvetica-Bold"].map(f => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)];
  sidor.forEach((s, i) => {
    const st = [...s, `BT /F1 8.500 Tf ${M} 34 Td ${hex(`${fot}, sida ${i + 1} av ${sidor.length}`)} Tj ET`].join("\n");
    obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${B} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${st.length} >>\nstream\n${st}\nendstream`);
  });
  let d = "%PDF-1.4\n"; const pos = obj.map((o, i) => { const p = d.length; d += `${i + 1} 0 obj\n${o}\nendobj\n`; return p }), xr = d.length;
  d += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
  return new Blob([Uint8Array.from(d, c => c.charCodeAt(0))], { type: "application/pdf" });
}

export function bilaga({ p, o, samrad, arter, varden, NAMN, KAT, sett, ort }) {
  const r = [], rub = t => r.push([t, { stl: 13.5, fet: true, fore: 16 }]), idag = new Date().toLocaleDateString("sv-SE");
  const bra = arter.filter(a => a.viktig && a.kat < 2).sort((x, y) => y.jur.styrka - x.jur.styrka || !!y.rl - !!x.rl), inne = bra.filter(a => a.kat === 0), nara = bra.filter(a => a.kat === 1);
  const tal = f => arter.filter(a => a.kat === 0 && f(a)).length;
  r.push(["Artlista och underlag", { stl: 21, fet: true }], [`${samrad ? "Samråd" : "Avverkningsanmälan"} ${p.Beteckn || ""}, ${ort(p.Kommun)}`, { stl: 13 }]);
  rub("Ärendet");
  for (const t of [p.Inkomdatum && `Anmäldes: ${new Date(p.Inkomdatum).toLocaleDateString("sv-SE")}`, p.AnmaldHa && `Anmäld areal: ${String(p.AnmaldHa).replace(".", ",")} hektar`, `Åtgärd: ${p.Samradsatgard || p.Avverktyp || "uppgift saknas"}`, `Mittpunkt: ${o.lat.toFixed(5)}, ${o.lon.toFixed(5)} (WGS 84)`, `Uppgifterna hämtades: ${idag}`]) if (t) r.push([t]);
  rub("Sammanfattning");
  r.push([`Inom området finns säkra fynd av ${tal(a => a.rl)} rödlistade arter, ${tal(a => a.jur.styrka > 1)} arter med starkt skydd i artskyddsförordningen och ${tal(a => a.nv.length)} naturvårdsarter. Samma art kan räknas i flera grupper.`]);
  if (varden.length) { rub("Naturvärden i öppna kartor"); varden.filter(v => v.id !== "kskog").forEach(v => r.push([`${NAMN[v.id]}: ${v.inne ? "överlappar området" : "inom cirka 100 meter"}`])) }
  if (sett) { rub("Egna iakttagelser"); sett.split("\n").filter(t => t.trim()).forEach(t => r.push([t])) }
  const grupp = (titel, l) => {
    if (!l.length) return; rub(`${titel} (${l.length})`);
    for (const a of l) {
      r.push([`${a.namn[0].toUpperCase() + a.namn.slice(1)}${a.vet && a.vet !== a.namn ? ` (${a.vet})` : ""}`, { fet: true, fore: 7 }]);
      r.push([[a.rl && `Rödlistad: ${KAT[a.rl]} (${a.rl})`, a.jur.kort, ...a.skydd.filter(x => x !== "Fridlyst"), ...a.nv].filter(Boolean).join(", ") || "Naturvårdsart", { in: 10 }]);
      if (a.jur.styrka > 1) r.push([a.jur.skal, { in: 10 }]);
      const f = a.fynd.filter(x => x.kat < 2);
      f.slice(0, 5).forEach(x => r.push([`${x.datum || "Okänt datum"}: ${x.lat.toFixed(5)}, ${x.lon.toFixed(5)}, noggrannhet ${x.osak} m, ${x.kat === 0 ? "i området" : Math.max(1, Math.round(x.avst)) + " m utanför"}${x.osakerArt ? ", osäker artbestämning" : ""}${x.ap ? ", artportalen.se/sighting/" + x.ap : ""}`, { stl: 9.5, in: 10 }]));
      if (f.length > 5) r.push([`och ${f.length - 5} fynd till`, { stl: 9.5, in: 10 }]);
    }
  };
  grupp("Arter med fynd inom området", inne); grupp("Arter med fynd inom 200 meter utanför", nara);
  if (!bra.length) { rub("Arter"); r.push(["Inga säkra fynd av rödlistade, fridlysta eller andra naturvårdsarter finns i öppna data. Området kan vara dåligt inventerat."]) }
  rub("Regler som kan ha betydelse");
  ["Artskyddsförordningen (2007:845): fåglar 4 §, arter med strikt EU-skydd 4 a och 7 §§, nationellt fridlysta arter 5 a–9 b §§. Från den 1 november 2026 gäller fyra skyddsnivåer (SFS 2026:1504).", "Miljöbalken 2 kap. 1–3 §§: den som vill avverka ska visa att reglerna följs, skaffa kunskap och vara försiktig.", "Miljöbalken 12 kap. 6 §: Skogsstyrelsen kan besluta om hänsyn, eller förbjuda åtgärden om naturmiljön annars skadas.", "Skogsvårdslagen (1979:429) 30 §: hänsyn till naturvårdens intressen.", "Rödlistning är inte i sig ett juridiskt skydd, men visar att arten riskerar att dö ut. Kontrollera gällande lydelser, eftersom flera regler ändras den 1 januari 2027."].forEach(t => r.push(["• " + t, { fore: 2 }]));
  rub("Metod och begränsningar");
  r.push(["Fynden kommer från SLU Artdatabanken. Bara fynd med en noggrannhet på 50 meter eller bättre är med. Skyddsklassade arter ingår inte. Att en art saknas betyder inte att den inte finns. Kartuppgifterna kommer från Skogsstyrelsen och Naturvårdsverket. Detta är ingen naturvärdesinventering (NVI)."]);
  return new File([pdf(r, `Underlag ${p.Beteckn || ""}, sammanställt med Skogsvakten ${idag}`)], `Artlista ${(p.Beteckn || "skog").replace(/[^\p{L}\d]+/gu, "-")}.pdf`, { type: "application/pdf" });
}
