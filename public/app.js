import { hamta, artlista, omrade, BUFFERT, SAKER } from "./arter.js";
import { LAGER, NAMN, merc, bild, andel, varden } from "./lager.js";
import * as mejl from "./mejl.js";
import { bilaga } from "./bilaga.js";
import * as adr from "./adresser.js";

const $ = id => document.getElementById(id), vy = $("vy"), ark = $("ark");
function h(tagg, o, ...barn) {
  const e = document.createElement(tagg);
  for (const [k, v] of Object.entries(o || {})) {
    if (v == null || v === false) continue;
    if (k === "on") for (const [n, f] of Object.entries(v)) e.addEventListener(n, f);
    else if (k === "class") e.className = v;
    else if (k in e && k !== "list") e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...barn.flat(9).filter(x => x != null && x !== false && x !== ""));
  return e;
}
const dag = d => d.toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });
const stor = s => s ? s[0].toUpperCase() + s.slice(1) : "";
const ort = s => (s || "").toLowerCase().replace(/(^|[\s-])\p{L}/gu, x => x.toUpperCase());
const tal = n => n.toLocaleString("sv-SE", { maximumFractionDigits: 1 });
const minne = { las(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, spara(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} } };
const lank = (text, href) => h("a", { href, target: "_blank", rel: "noopener" }, text);

// ---------- Arket (panelen) ----------
const mobil = matchMedia("(max-width:859px)");
function arkLage(l) {
  ark.dataset.lage = l;
  const H = ark.offsetHeight, y = { full: 0, halv: H - innerHeight * .63 + 66, lag: H - 110 }[l];
  ark.style.setProperty("--y", Math.max(0, y) + "px");
}
{
  let start = null, flyttat = 0;
  const g = $("grepp"), nu = () => parseFloat(ark.style.getPropertyValue("--y")) || 0;
  g.onpointerdown = e => { start = { y: e.clientY, fran: nu() }; flyttat = 0; g.setPointerCapture(e.pointerId); ark.classList.add("drar") };
  g.onpointermove = e => { if (!start) return; flyttat = e.clientY - start.y;
    ark.style.setProperty("--y", Math.max(0, Math.min(ark.offsetHeight - 80, start.fran + flyttat)) + "px") };
  g.onpointerup = g.onpointercancel = () => { if (!start) return; start = null; ark.classList.remove("drar");
    if (Math.abs(flyttat) < 8) { arkLage(ark.dataset.lage); return }
    const H = ark.offsetHeight, y = nu(), m = { full: 0, halv: H - innerHeight * .63 + 66, lag: H - 110 };
    arkLage(Object.keys(m).sort((a, b) => Math.abs(m[a] - y) - Math.abs(m[b] - y))[0]) };
  g.onclick = () => { if (Math.abs(flyttat) < 8) arkLage(ark.dataset.lage === "full" ? "halv" : ark.dataset.lage === "halv" ? "full" : "halv") };
  addEventListener("resize", () => arkLage(ark.dataset.lage));
}
let aktivVy = "";
function visaVy(namn, ...innehall) {
  const ny = namn !== aktivVy; aktivVy = namn;
  document.querySelectorAll("#meny button").forEach(b => b.dataset.vy === ({ arende: "nara", brev: "nara", skog: "nara", rita: "vakta", yttrande: "samrad" }[namn] || namn) ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  const alla = innehall.flat(9).filter(Boolean), huvud = [];
  while (alla[0]?.matches?.(huvud.some(e => e.tagName === "H1") ? "p:not([class]), .topp" : ".bak, h1, .topp")) huvud.push(alla.shift());
  ark.dataset.vy = namn;
  vy.replaceChildren(h("header", { class: "huvud" }, huvud), h("div", { class: "kropp" }, alla));
  if (ny) vy.scrollTop = 0;
}
$("meny").onclick = e => {
  const v = e.target.closest("button")?.dataset.vy; if (!v) return;
  slutaRita();
  if (v === "samrad" || v === "om") arkLage("full"); else arkLage("halv");
  avmarkera(); ({ nara: vyNara, samrad: vySamrad, vakta: vyVakta, om: vyOm })[v](); vy.scrollTop = 0;
};

// ---------- Karta ----------
if (!window.L) { vy.append(h("p", { class: "obs" }, "Kartan kunde inte laddas. Kontrollera internet och ladda om sidan.")); throw new Error("Leaflet saknas") }
const sparad = minne.las("plats", [59.883, 17.354, 11]);
const karta = L.map("karta", { zoomControl: false }).setView([sparad[0], sparad[1]], sparad[2]);
if (!mobil.matches) L.control.zoom({ position: "bottomright" }).addTo(karta);
const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', VYER = {
  vanlig: ["Karta", "https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: OSM }],
  terrang: ["Terräng", "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 19, maxNativeZoom: 17, attribution: OSM + ', <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' }],
  flyg: ["Flygfoto", "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, maxNativeZoom: 18, attribution: "Flygfoto: Esri, Maxar, Earthstar Geographics" }] };
let grund = null;
function bytKarta(id) {
  if (!VYER[id]) id = "vanlig";
  grund?.remove(); grund = L.tileLayer(VYER[id][1], VYER[id][2]).addTo(karta); minne.spara("karta", id);
  $("karta").classList.toggle("karta-vanlig", id === "vanlig");
}
$("kartval").onclick = () => { slutaRita(); avmarkera(); arkLage("full"); vySkog(); vy.scrollTop = 0 };
bytKarta(minne.las("karta", "vanlig"));

// Sök ort (Nominatim) eller koordinat
$("sok").onsubmit = async e => {
  e.preventDefault(); const t = $("ort").value.trim(), ut = $("traffar"), k = /^(\d{2}[.,]\d+)[\s,;]+(\d{1,2}[.,]\d+)$/.exec(t);
  if (!t) return;
  if (k) { const [la, lo] = [k[1], k[2]].map(x => +x.replace(",", ".")); ut.hidden = true; karta.setView([la, lo], 14); return }
  ut.hidden = false; ut.replaceChildren(h("div", {}, "Söker"));
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/search?" + new URLSearchParams({ q: t, format: "jsonv2", countrycodes: "se", limit: 5, "accept-language": "sv" }));
    if (!r.ok) throw 0;
    const d = await r.json();
    ut.replaceChildren(...(d.length ? d.map(x => h("button", { type: "button", on: { click: () => { ut.hidden = true; $("ort").blur(); karta.setView([+x.lat, +x.lon], /^(city|town|county|state|municipality|province)$/.test(x.addresstype) ? 11 : 13) } } }, x.display_name.split(", ").slice(0, 3).join(", "))) : [h("div", {}, "Hittar inget som heter så.")]));
  } catch { ut.replaceChildren(h("div", {}, "Sökningen svarar inte. Försök igen.")) }
};
$("ort").oninput = () => $("traffar").hidden = true;
addEventListener("click", e => { if (!e.target.closest("#sok")) $("traffar").hidden = true });
addEventListener("keydown", e => { if (e.key === "Escape") $("traffar").hidden = true });
karta.createPane("varden").style.zIndex = 350;
karta.createPane("fynd").style.zIndex = 450;
const fyndRita = L.canvas({ pane: "fynd", tolerance: 8 });
const fyndLager = L.layerGroup().addTo(karta);

const inst = Object.assign({ dagar: 42, avv: true, sam: true, skogstyp: "", lager: [], baraRor: false }, minne.las("inst", {}));
inst.lager = inst.lager.filter(id => NAMN[id]);
const sparaInst = () => minne.spara("inst", inst);
let poster = [], ytor = null, vald = null, bilder = {}, overlagg = {}, omgang = 0, vanta, lagerFel = [], laddFel = "";

// punkter och linjer (samråd) får en ruta runt sig så att arter kan sökas
function somYta(g) {
  if (/Polygon/.test(g.type)) return g;
  const p = g.type === "Point" ? [g.coordinates] : g.coordinates.flat(g.type === "MultiLineString" ? 1 : 0);
  const xs = p.map(x => x[0]), ys = p.map(x => x[1]), dy = 50 / 111320, dx = dy / Math.cos(ys[0] * Math.PI / 180);
  const [v, o, s, n] = [Math.min(...xs) - dx, Math.max(...xs) + dx, Math.min(...ys) - dy, Math.max(...ys) + dy];
  return { type: "Polygon", coordinates: [[[v, s], [o, s], [o, n], [v, n], [v, s]]] };
}
function frist(p) {
  const st = p.Skogstyp || p.SkogsTyp || "";
  if (!p.samrad && /fjäll|ädel/i.test(st)) return { tillstand: st };
  if (!p.Inkomdatum) return {};
  const inkom = new Date(p.Inkomdatum), ny = inkom >= new Date(2027, 0, 1), langd = ny ? 21 : 42, slut = new Date(inkom);
  slut.setDate(slut.getDate() + langd);
  const kvar = Math.ceil((slut - new Date()) / 864e5);
  return { inkom, slut, kvar, ny, gatt: Math.max(0, Math.min(1, 1 - kvar / langd)) };
}
function passarFilter(f) {
  const p = f.properties;
  if (p.samrad ? !inst.sam : !inst.avv) return false;
  if (inst.skogstyp && (p.Skogstyp || p.SkogsTyp) !== inst.skogstyp) return false;
  if (inst.baraRor && inst.lager.length) return inst.lager.some(id => bilder[id] && andel(bilder[id], f.geometry) > 0);
  return true;
}
const stil = f => ({ color: f === vald ? "#12402f" : f.properties.samrad ? "#b97400" : "#b3202f", weight: f === vald ? 4 : 2,
  fillColor: f.properties.samrad ? "#f5b52e" : "#d8394a", fillOpacity: f === vald ? .12 : .45 });

function ritaYtor() {
  const synliga = poster.filter(passarFilter);
  if (ytor) ytor.remove();
  ytor = L.geoJSON({ type: "FeatureCollection", features: synliga }, { style: stil, onEachFeature: (f, l) => l.on("click", () => { if (!ritning) oppna(f) }) }).addTo(karta);
  const antalF = inst.lager.length + (inst.skogstyp ? 1 : 0) + !inst.avv + !inst.sam + (inst.dagar !== 42 ? 1 : 0); $("kartval").lastElementChild.textContent = antalF ? `Filter (${antalF})` : "Filter";
  if (!lagerFel.length && !laddFel) $("lage").textContent = synliga.length === 1 ? "1 ärende" : `${synliga.length} ärenden`;
  else $("lage").textContent = laddFel || "Kunde inte hämta: " + lagerFel.join(", ");
  if (aktivVy === "nara") vyNara();
}

async function hamtaLager(min) {
  const b = karta.getBounds(), st = karta.getSize(), k = Math.min(1, 1400 / Math.max(st.x, st.y));
  const [v, s] = merc(b.getWest(), b.getSouth()), [o, n] = merc(b.getEast(), b.getNorth());
  bilder = {}; lagerFel = [];
  for (const id in overlagg) if (!inst.lager.includes(id)) { overlagg[id].remove(); URL.revokeObjectURL(overlagg[id]._url); delete overlagg[id] }
  await Promise.all(inst.lager.map(async id => {
    try {
      const x = await bild(id, [v, s, o, n], Math.max(16, Math.round(st.x * k)), Math.max(16, Math.round(st.y * k)));
      if (min !== omgang || !inst.lager.includes(id)) return;
      bilder[id] = x;
      if (overlagg[id]) { overlagg[id].remove(); URL.revokeObjectURL(overlagg[id]._url) }
      overlagg[id] = L.imageOverlay(URL.createObjectURL(x.blob), b, { pane: "varden", opacity: .65 }).addTo(karta);
    } catch { lagerFel.push(NAMN[id]) }
  }));
}

async function ladda() {
  const min = ++omgang, c = karta.getCenter(), z = karta.getZoom();
  minne.spara("plats", [c.lat, c.lng, z]);
  if (z < 9) { poster = []; laddFel = "Zooma in för att se avverkningar"; ritaYtor(); return }
  $("lage").textContent = "Hämtar"; laddFel = "";
  const q = `bbox=${karta.getBounds().toBBoxString()}&dagar=${inst.dagar}`, fragor = [];
  if (inst.avv) fragor.push(["/api/anmalningar?" + q, false]);
  if (inst.sam) for (const t of [2, 1, 0]) fragor.push([`/api/samrad?${q}&typ=${t}`, true]);
  const [svar] = await Promise.all([Promise.allSettled(fragor.map(f => hamta(f[0]))), hamtaLager(min)]);
  if (min !== omgang) return;
  const sedda = new Set(); poster = [];
  svar.forEach((r, i) => {
    if (r.status === "rejected") { laddFel = r.reason.message; return }
    if (r.value.exceededTransferLimit || r.value.properties?.exceededTransferLimit) laddFel = "Alla ärenden får inte plats, zooma in";
    for (const f of r.value.features || []) {
      if (!f.geometry) continue;
      const samrad = fragor[i][1], nyckel = JSON.stringify([samrad, f.properties.Beteckn, f.geometry.coordinates]);
      if (sedda.has(nyckel)) continue; sedda.add(nyckel);
      poster.push({ type: "Feature", properties: { ...f.properties, samrad }, geometry: somYta(f.geometry) });
    }
  });
  if (vald) { const samma = poster.find(f => f.properties.Beteckn === vald.properties.Beteckn && JSON.stringify(f.geometry) === JSON.stringify(vald.geometry)); if (samma) vald = samma; else poster.push(vald) }
  ritaYtor();
}
karta.on("moveend", () => { clearTimeout(vanta); vanta = setTimeout(ladda, 450) });
$("har").onclick = () => karta.locate({ setView: true, maxZoom: 12 });
karta.on("locationerror", () => $("lage").textContent = "Hittar inte din plats. Tillåt platsinfo i webbläsaren");

function zoomaTill(punkter, max = 16) {
  const under = mobil.matches ? innerHeight * .63 - 60 : 0;
  karta.fitBounds(punkter, { maxZoom: max, paddingTopLeft: [40, 60], paddingBottomRight: [40, 30 + under] });
}

// ---------- Vy: Nära dig ----------
const VAD = p => p.samrad ? stor(p.Samradsatgard || "Samråd") : /föryngring/i.test(p.Avverktyp || "") ? "Slutavverkning" : p.Avverktyp && !/saknas/i.test(p.Avverktyp) ? p.Avverktyp : "Avverkning";
const brick = t => h("span", { class: "dagar " + (t.kvar > 0 ? t.kvar <= 7 ? "akut" : t.kvar <= 14 ? "snart" : "lugn" : "ute") }, t.kvar > 0 ? [h("b", {}, String(t.kvar)), t.kvar === 1 ? "dag" : "dagar"] : t.tillstand ? "Kräver tillstånd" : "Tiden ute");
function vyNara() {
  const lista = poster.filter(passarFilter).map(f => ({ f, t: frist(f.properties) }))
    .sort((a, b) => ((a.t.kvar > 0 ? a.t.kvar : 9e3) - (b.t.kvar > 0 ? b.t.kvar : 9e3)) || (b.t.slut || 0) - (a.t.slut || 0));
  const brattom = lista.filter(x => x.t.kvar > 0 && x.t.kvar <= 14).length, n = lista.length, ny = !minne.las("valkommen", false), utzoomad = karta.getZoom() < 9;
  const stang = () => { minne.spara("valkommen", true); vyNara(); vy.scrollTop = 0 };
  visaVy("nara", h("h1", {}, utzoomad ? "Var är din skog?" : n === 0 ? "Lugnt i skogen här" : n === 1 ? "1 skog kan påverkas här" : `${n} skogar kan påverkas här`),
    h("p", {}, utzoomad ? "Sök en ort ovanför kartan eller använd din plats." : brattom ? `${brattom === 1 ? "En har" : brattom + " har"} högst två veckor kvar.` : n ? "Tryck på en för att se vad som lever där." : "Flytta kartan eller ändra filtret."),
    utzoomad ? h("button", { type: "button", class: "knapp topp gul", on: { click: () => $("har").click() } }, "Använd min plats") : null,
    ny ? h("section", { class: "ruta" }, h("h2", {}, "Så här skyddar du en skog"), h("ol", { class: "steg" }, h("li", {}, h("b", {}, "Hitta"), " Röda ytor kan avverkas, gula är på samråd."), h("li", {}, h("b", {}, "Se"), " Vilka arter lever där, och hur bråttom är det?"), h("li", {}, h("b", {}, "Säg ifrån"), " Skicka ett färdigt mejl till alla som bestämmer.")), h("button", { type: "button", class: "knapp ljus", on: { click: stang } }, "Jag förstår")) : null,
    n ? h("ul", { class: "kort" }, lista.slice(0, 60).map(({ f, t }) => { const p = f.properties;
      return h("li", {}, h("button", { type: "button", class: "arende rad", on: { click: () => oppna(f) } }, brick(t),
        h("span", { class: "m" }, h("b", {}, h("i", { class: "prick" + (p.samrad ? " s" : "") }), VAD(p)), h("span", { class: "liten" }, [p.AnmaldHa ? tal(p.AnmaldHa) + " hektar" : "", p.Kommun ? ort(p.Kommun) : ""].filter(Boolean).join(" i "))))) })) : null,
    n > 60 ? h("p", { class: "liten" }, `${n - 60} till. Zooma in för att se dem.`) : null);
}

// ---------- Vy: ett ärende ----------
let arende = null, fraga = 0;
function avmarkera() { fraga++; vald = null; arende = null; fyndLager.clearLayers(); ytor?.setStyle(stil) }
// Skogsranden: varje gran är en bit av väntetiden. När tiden går blir granarna stubbar.
function skogsrand(gatt) {
  const N = 14, falla = Math.round(gatt * N), e = h("div", { class: "rand" });
  let d = ""; for (let i = 0; i < N; i++) { const x = i * 22, s = [0, 5, 2, 7, 1, 4][i % 6];
    d += i < falla ? `<path class="stubbe" d="M${x + 7} 50v-8q4-2 8 0v8z"/>` : `<path class="gran" d="M${x + 11} ${4 + s}l-7 13h3.500l-5.500 12h4l-5 13h8.500v8h3v-8h8.500l-5-13h4l-5.500-12h3.500z"/>`; }
  e.innerHTML = `<svg viewBox="0 0 ${N * 22} 50" aria-hidden="true">${d}</svg>`;
  return e;
}
function band(p) {
  const t = frist(p);
  if (t.tillstand) return h("div", { class: "band topp" }, h("b", {}, "Kräver tillstånd"), skogsrand(0), h("span", {}, `${stor(t.tillstand.toLowerCase())}. Får inte avverkas utan Skogsstyrelsens tillstånd.`));
  if (t.kvar == null) return null;
  return h("div", { class: "band topp" }, h("b", {}, t.kvar > 0 ? `${t.kvar} ${t.kvar === 1 ? "dag" : "dagar"} kvar` : "Väntetiden är ute"), skogsrand(t.gatt),
    h("span", {}, (t.kvar > 0 ? `Får tidigast avverkas omkring ${dag(t.slut)}.` : "Arbetet kan redan ha börjat.").replace("avverkas", p.samrad ? "påbörjas" : "avverkas") + (t.ny ? " Väntetiden väntas bli kortare från 2027, så räkna med tre veckor." : t.kvar > 0 && t.slut.getFullYear() > 2026 ? " Reglerna ändras vid årsskiftet, så agera tidigt." : "")));
}
// Hur starka är argumenten för att skydda skogen?
function argument(a) {
  const s = a.arter.filter(x => x.viktig && x.kat === 0 && !x.bast.osakerArt), inne = a.varden.filter(v => v.inne).map(v => v.id), st = n => s.filter(x => x.jur.styrka === n);
  const tunga = inne.filter(x => ["nyckelbiotop", "bolag", "natura2000", "reservat", "biotopskydd"].includes(x)), rl = s.filter(x => x.rl).length;
  const niva = st(3).length || tunga.length ? 3 : st(2).length || rl >= 3 || inne.includes("naturvarde") ? 2 : 1;
  const skal = [st(3).length ? `${st(3).length} ${st(3).length === 1 ? "art" : "arter"} med strikt skydd` : "", st(2).length ? `${st(2).length} ${st(2).length === 1 ? "art" : "arter"} med starkt skydd` : "", rl ? `${rl} ${rl === 1 ? "rödlistad art" : "rödlistade arter"}` : "", ...tunga.map(x => NAMN[x].toLowerCase().replace("natura", "Natura"))].filter(Boolean);
  return h("section", { class: "ruta argument n" + niva }, h("span", { class: "trad", "aria-hidden": "true" }, [1, 2, 3].map(i => h("i", { class: i <= niva ? "pa" : "" }))),
    h("b", {}, ["", "Behöver fler fynd", "Goda argument", "Starka argument"][niva]), h("p", {}, skal.length ? stor(skal.join(", ")) + "." : "Inga säkra fynd av skyddsvärda arter än. Gå ut och leta, eller begär ut handlingarna."));
}
// Allt man kan göra, i den ordning som brukar ge mest
function plan(a) {
  const nyckel = "plan-" + (a.p.Beteckn || ""), gjort = new Set(minne.las(nyckel, []));
  const steg = [["handl", "Begär ut handlingarna", "Se vem som avverkar och vilken hänsyn som planeras", "handl"], ["leta", "Gå ut och leta arter", "Rapportera i Artportalen med exakt plats"], ["tips", "Mejla alla berörda", "Med artlista, och kopia till länsstyrelsen, kommunen och Naturskyddsföreningen", "tips"],
    ["bolag", "Skriv till skogsbolaget", "Be dem avstå, och fråga om certifiering", "bolag"], ["pol", "Kontakta politiker", "Kommunen, riksdagen och regeringen", "pol"], ["media", "Tipsa lokala medier", "Tidningar, SVT och Sveriges Radio i länet", "media"], ["over", "Överklaga", "Först när väntetiden gått ut eller ett beslut finns. Oftast genom en förening", "over"]];
  const rubrik = h("b"), upp = () => rubrik.textContent = `${gjort.size} av ${steg.length} klara`; upp();
  return h("div", {}, h("p", { class: "framsteg" }, rubrik), steg.map(([id, t, info, brev]) => h("div", { class: "kryss", style: "cursor:auto" },
    h("input", { type: "checkbox", checked: gjort.has(id), "aria-label": "Klart: " + t, on: { change: e => { e.target.checked ? gjort.add(id) : gjort.delete(id); minne.spara(nyckel, [...gjort]); upp() } } }),
    h("span", {}, h("b", {}, t), h("span", { class: "liten", style: "display:block" }, info), brev ? h("button", { type: "button", class: "bak", on: { click: () => vyTips(a, brev) } }, "Öppna färdigt brev") : null))));
}
async function oppna(f) {
  avmarkera(); vald = f; ytor?.setStyle(stil); arkLage("halv");
  const min = fraga, p = f.properties, o = omrade(f.geometry);
  arende = { f, p, o, samrad: p.samrad, arter: [], varden: [], klar: false };
  zoomaTill([[o.s, o.v], [o.n, o.o]]);
  const laddar = t => h("p", { class: "laddar" }, t), vRuta = h("div", {}, laddar("Söker i skogskartorna")), aRuta = h("div", {}, laddar("Hämtar arter, det kan ta en halv minut")), argRuta = h("div"), a = arende;
  let flik = "arter", vKlar = false;
  const flikar = { arter: ["Arter", aRuta], skog: ["Skogen", vRuta], gora: ["Att göra", plan(a)] }, rad = h("div", { class: "flikar", role: "tablist" });
  const visaFlik = k => { flik = k; for (const [id, [, e]] of Object.entries(flikar)) e.hidden = id !== k; rad.replaceChildren(...Object.entries(flikar).map(([id, [t]]) => h("button", { type: "button", role: "tab", "aria-selected": String(id === k), on: { click: () => visaFlik(id) } }, t))) };
  visaFlik(flik);
  const bedom = () => { if (a.klar && vKlar) argRuta.replaceChildren(argument(a)) };
  a.rita = () => visaVy("arende",
    h("button", { type: "button", class: "bak", on: { click: () => { avmarkera(); vyNara() } } }, "Tillbaka"),
    h("h1", {}, VAD(p) + (p.Kommun ? " i " + ort(p.Kommun) : "")),
    h("p", {}, p.AnmaldHa ? `${tal(p.AnmaldHa)} hektar, ungefär ${Math.max(1, Math.round(p.AnmaldHa / .714))} ${Math.round(p.AnmaldHa / .714) > 1 ? "fotbollsplaner" : "fotbollsplan"}` : "Okänd storlek"),
    band(p), h("button", { type: "button", class: "knapp topp gul", on: { click: () => vyTips(a) } }, "Säg ifrån"),
    argRuta, rad, aRuta, vRuta, flikar.gora[1]);
  a.rita(); vy.scrollTop = 0;
  varden(f.geometry).then(v => {
    if (min !== fraga) return; a.varden = v.rader; vKlar = true; bedom();
    vRuta.replaceChildren(v.rader.length ? h("ul", { class: "varden" }, v.rader.sort((x, y) => y.inne - x.inne).map(r => h("li", {}, h("i", { class: "lov" + (r.inne ? "" : " tom") }), h("span", {}, h("b", {}, NAMN[r.id]), h("span", { class: "liten" }, r.inne ? "Överlappar området" : "Inom 100 meter"))))) : h("p", {}, "Inga utpekade värden i kartorna. All värdefull skog är inte kartlagd."),
      v.fel.length ? h("p", { class: "liten" }, "Kunde inte kontrollera: " + v.fel.join(", ") + ".") : "", h("h2", {}, "Om ärendet"), h("dl", {}, [["Ärende", p.Beteckn], ["Anmält", p.Inkomdatum && dag(new Date(p.Inkomdatum))], ["Skogstyp", p.Skogstyp || p.SkogsTyp], ["Status", p.Status], ["Typ", p.Avverktyp]].filter(x => x[1]).map(([k, x]) => [h("dt", {}, k), h("dd", {}, x)])));
  });
  try { const s = await artlista(f.geometry); if (min !== fraga) return; a.arter = s.arter; a.klar = true; artRuta(aRuta, s, a); bedom() }
  catch (x) { if (min === fraga) aRuta.replaceChildren(h("p", { class: "obs" }, x.message)) }
}

// Filtervalen ligger kvar mellan ärenden
const KAT = { CR: "akut hotad", EN: "starkt hotad", VU: "sårbar", NT: "nära hotad", DD: "kunskapsbrist", RE: "nationellt utdöd" };
const val = { stark: false, fridlyst: false, rodlistad: false, nv: false, kat: new Set(), grupp: "" };
const arFridlyst = a => a.skydd.includes("Fridlyst");
const passar = a => (!val.stark || a.jur.styrka > 1) && (!val.fridlyst || arFridlyst(a)) && (!val.rodlistad || a.rl) && (!val.nv || a.nv.length)
  && (!val.kat.size || val.kat.has(a.rl)) && (!val.grupp || a.grupp === val.grupp);

function artRuta(ruta, s, a) {
  const alla = s.arter, antal = f => alla.filter(f).length, lista = h("div"), knappar = [];
  let valdArt = null, visaLed = false, visaOvr = false;
  function knapp(text, n, pa, vaxla) {
    if (!n && !pa()) return null;
    const b = h("button", { type: "button", on: { click: () => { vaxla(); rita() } } }, `${text} (${n})`);
    knappar.push([b, pa]); return b;
  }
  const grupp = h("select", { "aria-label": "Artgrupp", on: { change: e => { val.grupp = e.target.value; rita() } } }, new Option("Alla artgrupper", ""),
    [...new Set(alla.map(x => x.grupp).concat(val.grupp || []))].sort((x, y) => x.localeCompare(y, "sv")).map(g => new Option(`${g} (${antal(x => x.grupp === g)})`, g)));
  const rensa = h("button", { type: "button", on: { click: () => { Object.assign(val, { stark: false, fridlyst: false, rodlistad: false, nv: false, grupp: "" }); val.kat.clear(); rita() } } }, "Rensa");
  const aktivt = () => !!(val.stark || val.fridlyst || val.rodlistad || val.nv || val.kat.size || val.grupp);
  const filter = h("details", { open: aktivt() }, h("summary", {}, "Filtrera arter"), h("div", { class: "val" },
    knapp("Starkast skydd", antal(x => x.jur.styrka > 1), () => val.stark, () => val.stark = !val.stark),
    knapp("Fridlyst", antal(arFridlyst), () => val.fridlyst, () => val.fridlyst = !val.fridlyst),
    knapp("Rödlistad", antal(x => x.rl), () => val.rodlistad, () => val.rodlistad = !val.rodlistad),
    knapp("Naturvårdsart", antal(x => x.nv.length), () => val.nv, () => val.nv = !val.nv),
    Object.keys(KAT).map(k => knapp(`${k} ${KAT[k]}`, antal(x => x.rl === k), () => val.kat.has(k), () => val.kat.delete(k) || val.kat.add(k))), grupp, rensa));

  function rad(x) {
    const b = x.bast, plats = b.kat === 0 ? "i området" : b.kat === 1 ? `${Math.max(1, Math.round(b.avst))} m utanför` : "osäker plats";
    return h("li", {}, h("button", { type: "button", class: "rad" + (x === valdArt ? " vald" : ""), "aria-pressed": String(x === valdArt), on: { click: () => { valdArt = x === valdArt ? null : x; rita(); if (valdArt) visaArt(x) } } },
      h("span", { class: "m" }, h("b", {}, stor(x.namn)), x.vet !== x.namn ? h("i", { class: "liten" }, x.vet) : null,
        h("span", { style: "display:block" }, x.rl ? h("span", { class: "t r" }, `${x.rl} ${KAT[x.rl]}`) : null, x.jur.kort ? h("span", { class: "t s" + (x.jur.styrka > 1 ? " stark" : "") }, x.jur.kort) : null, x.nv.map(t => h("span", { class: "t n" }, t))),
        h("span", { class: "liten" }, `${b.datum || "Okänt datum"}${x.gammalt ? " (gammalt)" : ""}, ${plats}, ${b.osak == null ? "okänd noggrannhet" : "±" + b.osak + " m"}${x.fynd.length > 1 ? `, ${x.fynd.length} fynd` : ""}${b.osakerArt ? ", osäker artbestämning" : ""}`))));
  }
  function visaArt(x) {
    if (mobil.matches) arkLage("halv");
    zoomaTill(x.fynd.map(f => [f.lat, f.lon]).concat([[a.o.lat, a.o.lon]]), 17);
  }
  function punkter(arter) {
    fyndLager.clearLayers();
    let n = 0;
    for (const x of arter) for (const f of x.fynd) {
      const i = x === valdArt;
      if ((valdArt && !i) || (f.kat === 2 && !visaLed && !i) || n++ > 1500) continue;
      const led = f.kat === 2;
      if (i && f.osak) fyndLager.addLayer(L.circle([f.lat, f.lon], { renderer: fyndRita, radius: f.osak, color: "#12402f", weight: 1, dashArray: "4 4", fillOpacity: .04, interactive: false }));
      fyndLager.addLayer(L.circleMarker([f.lat, f.lon], { renderer: fyndRita, radius: i ? 8 : 6, color: "#12402f", weight: 2, fillColor: x.rl ? "#f5b52e" : "#fff", fillOpacity: led ? .25 : 1, dashArray: led ? "3 3" : null })
        .bindPopup(() => h("div", {}, h("b", {}, stor(x.namn)), h("br"), `${f.datum || "Okänt datum"}, ${f.osak == null ? "okänd noggrannhet" : "±" + f.osak + " m"}`,
          f.ap ? [h("br"), lank("Visa i Artportalen", "https://www.artportalen.se/sighting/" + f.ap)] : null)));
    }
  }
  function rita() {
    knappar.forEach(([b, pa]) => b.setAttribute("aria-pressed", String(pa()))); grupp.value = val.grupp; rensa.hidden = !aktivt();
    const t = alla.filter(passar), v = t.filter(x => x.viktig), inne = v.filter(x => x.kat === 0), ute = v.filter(x => x.kat === 1), led = v.filter(x => x.kat === 2), ovr = t.filter(x => !x.viktig);
    if (valdArt && !t.includes(valdArt)) valdArt = null;
    const fall = (text, info, arter, oppen, satt) => arter.length ? h("details", { open: oppen, on: { toggle: e => { if (e.target.open !== oppen) { oppen = e.target.open; satt(oppen); punkter(visaOvr ? t : v) } } } }, h("summary", {}, `${text} (${arter.length})`), info ? h("p", { class: "liten" }, info) : null, h("ul", { class: "lista" }, arter.map(rad))) : "";
    const kvar = frist(a.p).kvar, sakra = alla.filter(x => x.viktig && x.kat === 0).length;
    lista.replaceChildren(
      sakra < 3 ? h("p", { class: "obs" }, h("b", {}, "Dåligt inventerad? "), `Bara ${sakra} ${sakra === 1 ? "utpekad art har ett säkert fynd" : "utpekade arter har säkra fynd"} här. ${kvar > 0 ? `Du har ${kvar} ${kvar === 1 ? "dag" : "dagar"} på dig att gå ut och leta.` : "Att arter saknas betyder inte att de inte finns."}`) : "",
      aktivt() && !t.length ? h("p", {}, "Inga arter passar filtret.") : "",
      ...(inne.length ? [h("h2", {}, `Fynd i området (${inne.length})`), h("p", { class: "liten" }, `Platsen är känd på ±${SAKER} m eller bättre. Nyaste först. Tryck på en art för att se den på kartan.`), h("ul", { class: "lista" }, inne.map(rad))] : []),
      ...(ute.length ? [h("h2", {}, `Inom ${BUFFERT} meter utanför (${ute.length})`), h("ul", { class: "lista" }, ute.map(rad))] : []),
      fall("Kan finnas här, leta efter dem", "Osäker plats. Använd listan när du går ut, inte i yttranden.", led, visaLed, x => visaLed = x),
      fall("Övriga arter", "", ovr, visaOvr, x => visaOvr = x),
      h("p", { class: "liten" }, "Mörkblå märkning: skyddet kan stoppa eller begränsa en avverkning. Rödlistning och lägre fridlysning gör det sällan ensamma, men visar att skogen är värdefull. Skyddsklassade arter visas inte. ", lank("Rapportera egna fynd i Artportalen", "https://www.artportalen.se/")));
    punkter(visaOvr ? t : v);
  }
  ruta.replaceChildren(...s.varningar.map(x => h("p", { class: "obs" }, x)), alla.length ? filter : "", lista);
  rita();
}

// ---------- Brev ----------
function laddaNer(fil) { const u = URL.createObjectURL(fil), l = h("a", { href: u, download: fil.name }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000) }
function brevRuta(gor, kopior = () => [], fil = null, alla = false, oppen = false, hemlig = false) {
  let andrad = false, knapptext = null;
  const till = h("input", { type: "email", autocomplete: "off" }), amne = h("input", {}), text = h("textarea", { class: "brev", on: { input: () => andrad = true } }), info = h("p", { class: "liten", role: "status" });
  const nu = () => ({ till: till.value.trim(), kopia: kopior(), hemlig, amne: amne.value, text: text.value });
  const klar = m => /\[[^\]]+\]/.test(m.text) ? "Fyll i det som står inom [hakparentes] först." : "";
  const uppdatera = () => { const m = gor(); if (m.till || hemlig || !till.value) till.value = m.till; knapptext?.(); if (!andrad) { amne.value = m.amne; text.value = m.text } else info.textContent = "Du har ändrat brevet själv, så fälten ovanför uppdaterar det inte längre." };
  uppdatera();
  const huvud = h("button", { type: "button", class: "knapp" }); knapptext = () => { const n = 1 + kopior().length; huvud.textContent = alla ? (n > 1 ? `Mejla alla ${n} och hämta bilagan` : "Mejla och hämta bilagan") : fil ? "Öppna mejlet och hämta bilagan" : "Öppna i min mejlapp" };
  knapptext();
  return { uppdatera, knapptext, el: [
    h("details", { class: "ruta", open: oppen }, h("summary", {}, "Läs och ändra brevet"), h("label", { class: "falt" }, "Till", till), h("label", { class: "falt" }, "Ämne", amne), h("label", { class: "falt" }, "Brev", text)),
    (huvud.onclick = () => { const m = nu(), fel = klar(m) || (m.till ? "" : "Fyll i vem brevet ska till."); if (fel) { info.textContent = fel; return }
      const l = mejl.lank(m); const f = fil?.(); if (f) laddaNer(f);
      info.textContent = (f ? `Bilagan ”${f.name}” laddades ner. Lägg till den i mejlet innan du skickar. ` : "Öppnar din mejlapp. Du skickar själv. ") + (l.length > 1900 ? "Blir texten avklippt, använd Kopiera brevet." : "");
      setTimeout(() => location.href = l, f ? 700 : 0) }, huvud), info, h("p", { class: "liten" }, "Mejlet skickas från din egen adress, och svaren kommer till din inkorg. Öppnas ingen mejlapp? Använd Gmail eller Outlook i webbläsaren:"), h("div", { class: "par" },
    Object.entries(mejl.webb).map(([n, gor2]) => h("button", { type: "button", class: "knapp ljus", on: { click: () => { const m = nu(), fel = klar(m) || (m.till ? "" : "Fyll i vem brevet ska till."); if (fel) { info.textContent = fel; return } window.open(gor2(m), "_blank", "noopener"); const f = fil?.(); if (f) { laddaNer(f); info.textContent = `Bilagan ”${f.name}” laddades ner. Lägg till den i mejlet innan du skickar.` } } } }, n)),
    fil && mobil.matches && navigator.canShare?.({ files: [new File(["x"], "x.pdf", { type: "application/pdf" })] }) ? h("button", { type: "button", class: "knapp ljus", on: { click: async () => { const m = nu(), fel = klar(m); if (fel) { info.textContent = fel; return }
      const f = fil(); navigator.clipboard?.writeText([m.till, ...m.kopia].join(", ")).catch(() => {});
      try { await navigator.share({ files: [f], title: m.amne, text: m.text }); info.textContent = "Adresserna är kopierade, klistra in dem i Till." } catch (x) { if (x.name !== "AbortError") info.textContent = "Det gick inte att dela. Använd knappen ovanför." } } } }, "Dela brev med bilaga") : null,
    fil ? h("button", { type: "button", class: "knapp ljus", on: { click: () => laddaNer(fil()) } }, "Hämta bilagan") : null,
    h("button", { type: "button", class: "knapp ljus", on: { click: async () => { const m = nu(); try { await navigator.clipboard.writeText(m.text); info.textContent = "Brevet är kopierat. Klistra in det i ett mejl till " + ([m.till, ...m.kopia].filter(Boolean).join(", ") || "mottagaren") + "." } catch { text.select(); info.textContent = "Markera och kopiera texten." } } } }, "Kopiera brevet")),
    h("p", { class: "liten" }, "Brev till myndigheter blir oftast offentliga, även ditt namn. Skriv inget om markägaren som person.")].filter(Boolean) };
}
function falt(text, extra, ...vad) { const e = h(...vad); return [h("label", { class: "falt" }, text, extra ? h("span", { class: "liten", style: "display:block;font-weight:400" }, extra) : null, e), e] }

function vyTips(a, sort = "tips") {
  arkLage("full");
  const t = frist(a.p), lk = Object.keys(LANEN).find(k => (a.p.Lan || "").toLowerCase().startsWith(LANEN[k].toLowerCase()));
  const dagE = t.slut ? dag(new Date(+t.slut + 21 * 864e5)) : "";
  const INFO = {
    tips: "Visa Skogsstyrelsen vad som lever här, innan väntetiden går ut. Konkreta fynd kan få dem att kräva hänsyn eller säga nej.",
    pol: "Politiker avgör sällan enskilda avverkningar. Men kommunen kan äga mark och bilda naturreservat, och riksdagen bestämmer reglerna.",
    bolag: "Vem som avverkar står ofta i handlingarna. Skriv till företag, inte till privatpersoner.",
    media: "Journalister avgör själva vad de skriver om. Ett kort och konkret tips har störst chans. Kryssa ur dem som inte ska ha det.",
    over: (t.tillstand ? "Skogen kräver tillstånd, så det är beslutet om tillstånd som kan överklagas. " : t.kvar > 0 ? `För tidigt, om Skogsstyrelsen inte redan har fattat ett beslut. Använd ”Mejla alla” nu. Har de inte ingripit omkring ${dag(t.slut)} går det att överklaga. ` : t.slut ? `Har Skogsstyrelsen inte ingripit kan det räknas som ett beslut. Skynda: räkna med tre veckor, alltså till omkring ${dagE}. Tiden kan ha börjat senare om anmälan var ofullständig, så begär ut handlingarna. ` : "") + "Oftast måste en förening överklaga. Låt någon juridiskt kunnig läsa innan du skickar.",
    handl: "Här ser du vem som ska avverka, vilken hänsyn som planeras, om anmälan är komplett och om det finns ett beslut." };
  let b, komm = "";
  const info = h("p"), plats = h("div"), val2 = h("div", { class: "val rull" }), mott = h("div"), mRuta = h("div");
  const medier = adr.medier(lk).map(([n, e]) => { const ruta = h("input", { type: "checkbox", checked: true, on: { change: () => b.uppdatera() } }); return { ruta, e, el: h("label", { class: "kryss" }, ruta, h("span", {}, h("b", {}, n), h("span", { class: "liten" }, e))) } }), valdaM = () => medier.filter(x => x.ruta.checked).map(x => x.e);
  mRuta.append(h("h2", {}, "De här får tipset"), ...medier.map(x => x.el));
  const [l1, sett] = falt("Vad har du själv sett?", "Arter, gamla träd, död ved, bäckar. Det väger tyngst.", "textarea", { on: { input: () => b.uppdatera() } });
  const [l2, namn] = falt("Ditt namn", "", "input", { autocomplete: "name", value: minne.las("namn", ""), on: { input: () => { minne.spara("namn", namn.value); b.uppdatera() } } });
  const vem = h("select", { on: { change: () => rita() } }, [["kommun", "Kommunens politiker"], ["riksdag", "En riksdagsledamot"], ["regering", "Regeringen"]].map(([k, x]) => new Option(x, k)));
  const l5 = h("label", { class: "falt" }, "Vem vill du skriva till?", vem, h("span", { class: "liten", style: "font-weight:400" }, lank("Hitta riksdagsledamöter", "https://www.riksdagen.se/sv/kontakt/")));
  // mottagare: [id, rubrik, adress, vald från början]
  const lista = [["lst", lk ? "Länsstyrelsen i " + LANEN[lk] : "Länsstyrelsen", adr.lst(lk)], ["kommun", a.p.Kommun ? "Kommunen, " + ort(a.p.Kommun) : "Kommunen", ""], ["nsf", "Naturskyddsföreningen", minne.las("nsf-" + lk, "") || adr.nsf(lk)]]
    .map(([id, rubrik, e]) => { const ruta = h("input", { type: "checkbox", checked: !!e, "aria-label": "Skicka kopia till " + rubrik, on: { change: () => b.uppdatera() } }),
      epost = h("input", { type: "email", value: e, "aria-label": "E-post till " + rubrik, style: "width:100%;margin-top:4px", on: { input: () => { ruta.checked = /@.+\./.test(epost.value); b.uppdatera() }, change: () => { if (id === "nsf") minne.spara("nsf-" + lk, epost.value.trim()) } } });
      return { id, ruta, epost, el: h("div", { class: "kryss", style: "cursor:auto" }, ruta, h("span", { style: "flex:1;min-width:0" }, h("b", {}, rubrik), epost)) } });
  const kopior = () => sort === "media" ? valdaM().slice(1) : sort === "tips" ? lista.filter(x => x.ruta.checked).map(x => x.epost.value.trim()).filter(x => /^[^@\s?&,]+@[^@\s?&,]+\.[^@\s?&,]+$/.test(x)) : [];
  mott.append(h("h2", {}, "De här får mejlet"),  h("div", { class: "kryss", style: "cursor:auto" }, h("input", { type: "checkbox", checked: true, disabled: true, "aria-label": "Skogsstyrelsen får alltid mejlet" }), h("span", {}, h("b", {}, "Skogsstyrelsen"), h("span", { class: "liten" }, adr.SKS))), ...lista.map(x => x.el));
  const data = () => ({ p: a.p, o: a.o, samrad: a.samrad, arter: a.arter, varden: a.varden, NAMN, KAT, ort, sett: sett.value.trim(), namn: namn.value.trim(), vem: vem.value, kommunEpost: komm, frist: t, kopiaTill: lista.filter(x => x.ruta.checked).map(x => x.id) });
  function rita() {
    b = brevRuta(() => ({ tips: mejl.tips, over: mejl.overklaga, handl: mejl.handlingar, pol: mejl.politiker, bolag: mejl.bolag, media: d => ({ ...mejl.media(d), till: valdaM()[0] || "" }) })[sort](data()), kopior, sort === "handl" ? null : () => bilaga(data()), sort === "tips" || sort === "media", sort !== "tips" && sort !== "media", sort === "media");
    info.textContent = INFO[sort]; l1.hidden = sort === "handl"; l5.hidden = sort !== "pol"; mott.hidden = sort !== "tips"; mRuta.hidden = sort !== "media";
    val2.replaceChildren(...[["tips", "Mejla alla"], ["media", "Tidningar"], ["pol", "Politiker"], ["bolag", "Skogsbolag"], ["over", "Överklaga"], ["handl", "Begär ut handlingar"]].map(([k, x]) => h("button", { type: "button", "aria-pressed": String(sort === k), on: { click: () => { sort = k; rita() } } }, x)));
    plats.replaceChildren(...b.el);
  }
  rita();
  adr.kommun(a.p).then(e => { komm = e; const k = lista.find(x => x.id === "kommun"); if (e && !k.epost.value) { k.epost.value = e; k.ruta.checked = true; b.uppdatera() } else if (!e && !k.epost.value) k.epost.placeholder = "Hittade ingen adress"; if (sort === "pol") b.uppdatera() });
  visaVy("brev", h("button", { type: "button", class: "bak", on: { click: () => { arkLage("halv"); a.rita() } } }, "Tillbaka"), h("h1", {}, "Säg ifrån"), info,
    !a.klar ? h("p", { class: "obs" }, "Arterna är inte hämtade än. Gå tillbaka och vänta om du vill ha med dem.") : null, val2, l5, l1, l2, mott, mRuta, plats);
}

// ---------- Vy: Skogstyp ----------
function vySkog() {
  const typer = ["Normal skog", "Fjällnära skog", "Ädellövskog"], nu = minne.las("karta", "vanlig");
  const knapp = (t, pa, klick) => h("button", { type: "button", "aria-pressed": String(pa), on: { click: () => { klick(); vySkog() } } }, t), kryss = (id, t, info, pa, andra) => h("label", { class: "kryss" }, h("input", { type: "checkbox", checked: pa, on: { change: e => andra(e.target.checked) } }), h("span", {}, h("b", {}, t), info ? h("span", { class: "liten" }, info) : null));
  visaVy("skog", h("button", { type: "button", class: "bak", on: { click: () => { arkLage("halv"); vyNara(); vy.scrollTop = 0 } } }, "Visa kartan"), h("h1", {}, "Karta och filter"),
    h("h2", {}, "Kartvy"), h("div", { class: "val delad" }, Object.entries(VYER).map(([k, v]) => knapp(v[0], k === nu, () => bytKarta(k)))),
    h("h2", {}, "Visa"), h("div", { class: "val" }, knapp("Avverkningar", inst.avv, () => { inst.avv = !inst.avv; sparaInst(); ladda() }), knapp("Samråd i skogen", inst.sam, () => { inst.sam = !inst.sam; sparaInst(); ladda() })),
    h("label", { class: "falt" }, "Anmälda", h("select", { on: { change: e => { inst.dagar = +e.target.value; sparaInst(); ladda() } } }, [[42, "Senaste 6 veckorna"], [90, "Senaste 3 månaderna"], [365, "Senaste året"]].map(([v, t]) => new Option(t, v, false, v === inst.dagar)))),
    h("label", { class: "falt" }, "Skogstyp", h("select", { on: { change: e => { inst.skogstyp = e.target.value; sparaInst(); ritaYtor() } } }, new Option("Alla", ""), typer.map(t => new Option(t, t, false, t === inst.skogstyp)))),
    LAGER.map(([rubrik, lager]) => [h("h2", {}, rubrik), lager.map(([id, namn, info]) => kryss(id, namn, info, inst.lager.includes(id), pa => { inst.lager = pa ? [...inst.lager, id] : inst.lager.filter(x => x !== id); sparaInst(); ladda() }))]),
    h("section", { class: "ruta" }, kryss("bara", "Visa bara ärenden som rör skogen jag kryssat i", "Dölj alla andra", inst.baraRor, pa => { inst.baraRor = pa; sparaInst(); ritaYtor() })),
    h("button", { type: "button", class: "knapp", on: { click: () => { arkLage("halv"); vyNara(); vy.scrollTop = 0 } } }, "Visa kartan"),
    h("p", { class: "liten" }, "Kartor från Skogsstyrelsen och Naturvårdsverket. All värdefull skog är inte kartlagd."));
}

// ---------- Vy: Samråd ----------
const LANEN = { blekinge: "Blekinge", dalarna: "Dalarna", gotland: "Gotland", gavleborg: "Gävleborg", halland: "Halland", jamtland: "Jämtland", jonkoping: "Jönköping", kalmar: "Kalmar", kronoberg: "Kronoberg", norrbotten: "Norrbotten", skane: "Skåne", stockholm: "Stockholm", sodermanland: "Södermanland", uppsala: "Uppsala", varmland: "Värmland", vasterbotten: "Västerbotten", vasternorrland: "Västernorrland", vastmanland: "Västmanland", "vastra-gotaland": "Västra Götaland", orebro: "Örebro", ostergotland: "Östergötland" };
// Orter man vaktar. Bara de synkas.
const LANKOD = { "01": "stockholm", "03": "uppsala", "04": "sodermanland", "05": "ostergotland", "06": "jonkoping", "07": "kronoberg", "08": "kalmar", "09": "gotland", 10: "blekinge", 12: "skane", 13: "halland", 14: "vastra-gotaland", 17: "varmland", 18: "orebro", 19: "vastmanland", 20: "dalarna", 21: "gavleborg", 22: "vasternorrland", 23: "jamtland", 24: "vasterbotten", 25: "norrbotten" };
let orter = minne.las("orter", []), lagrat = minne.las("samrad2", {}), synkar = null, synkText = "";
const sparaSamrad = () => minne.spara("samrad2", lagrat), gammalt = k => !lagrat[k] || Date.now() - lagrat[k].tid > 12 * 36e5;
const lanAv = kod => LANKOD[kod.slice(0, 2)], idagISO = () => new Date().toLocaleDateString("sv-SE");
const kalloNycklar = () => [...orter.map(o => "k" + o.kod), ...new Set(orter.map(o => "t" + lanAv(o.kod))), ...new Set(orter.map(o => "l" + lanAv(o.kod)))];

// Letar på kommunens webbplats, bästa länken först, högst 45 sidor
async function sokKommun(o, steg) {
  const g = lagrat["k" + o.kod], ko = [["/", 1, 0], ...(g?.nav || []).map(v => [v, 20, 0])], sedda = new Set(), traffar = [], nav = []; let sidor = 0, fel = 0;
  const arbeta = async () => {
    while (ko.length && sidor + fel < 45) {
      ko.sort((x, y) => y[1] - x[1]);
      const [vag, , djup] = ko.shift(); if (sedda.has(vag)) continue; sedda.add(vag);
      try {
        const d = await hamta(`/api/kommunsida?v=3&kod=${o.kod}&sida=${encodeURIComponent(vag)}`); sidor++; sedda.add(d.vag); steg(sidor);
        if (d.period) traffar.push(d);
        if (/detaljplan|samråd|granskning/i.test(d.titel) && d.lankar.filter(l => l.p >= 8).length > 1 && nav.length < 3) nav.push(vag);
        if (djup < 5) for (const l of d.lankar) if (!sedda.has(l.vag)) ko.push([l.vag, l.p - djup * .3, djup + 1]);
      } catch { fel++ }
    }
  };
  // startsidan först, sedan flera sidor samtidigt
  ko.shift(); sedda.add("/");
  try { const d = await hamta(`/api/kommunsida?v=3&kod=${o.kod}`); sidor++; for (const l of d.lankar) ko.push([l.vag, l.p, 1]) } catch { fel++ }
  await Promise.all([arbeta(), arbeta(), arbeta()]);
  if (!sidor) throw new Error("svarar inte");
  // en listsida och en plansida kan visa samma datum: behåll plansidan
  const unika = [...new Map(traffar.map(d => [d.lank, d])).values()];
  return { sidor, nav, alla: unika.filter(d => !unika.some(e => e !== d && e.period.slut === d.period.slut && (e.vag.startsWith(d.vag.replace(/\.html?$|\/$/, "") + "/") || (e.titel === d.titel && e.vag > d.vag)))) };
}
async function sokTrafikverket(lan, steg) {
  const { kallor } = await hamta("/api/bygge?lan=" + lan), alla = [], ko = []; let sidor = 0;
  for (let i = 0; i < kallor.length; i++) try { (await hamta(`/api/bygge?lan=${lan}&kalla=${i}`)).sidor.forEach(s => ko.push([i, s])) } catch (x) { if (!i) throw x }
  await Promise.all([1, 2, 3].map(async () => { for (let x; (x = ko.shift());) try { const d = await hamta(`/api/bygge?v=3&lan=${lan}&kalla=${x[0]}&sida=${encodeURIComponent(x[1].vag)}`); sidor++; steg(sidor); if (d.period) alla.push({ ...d, titel: d.titel || x[1].titel }) } catch {} }));
  return { sidor, alla };
}
async function sokLan(lan) {
  const d = await hamta("/api/kungorelser?lan=" + lan);
  if (!d.hittad) throw new Error("svarar inte");
  return { sidor: 1, alla: d.poster.filter(p => /synpunkt|yttra|samråd|ansökan|ansöker/i.test(p.titel + " " + p.text)).map(p => { const s = sistaDag(p.text);
    return { titel: p.titel, lank: p.lank, text: p.text, period: s ? { slut: s.toLocaleDateString("sv-SE"), start: null, typ: "Kungörelse" } : null, vem: "Länsstyrelsen " + LANEN[lan], typ: "lansstyrelse", klass: /skog|naturreservat|natura 2000|artskydd|biotop|strandskydd|vindkraft|täkt|torv|gruv|våtmark|naturvärde/i.test(p.titel + " " + p.text) ? "skog" : "stad" } }).filter(p => !p.period || p.period.slut >= idagISO()) };
}
async function synka2(tvinga) {
  if (synkar || !orter.length) return synkar;
  synkar = (async () => {
    for (const n of kalloNycklar()) {
      if (!tvinga && !gammalt(n)) continue;
      const id = n.slice(1), o = orter.find(x => x.kod === id), namn = n[0] === "k" ? o?.namn : (n[0] === "t" ? "Trafikverket i " : "Länsstyrelsen ") + LANEN[id];
      if (!namn) continue;
      const steg = s => { synkText = `Letar hos ${namn}. ${s} sidor lästa.`; const e = $("synk"); if (e) e.textContent = synkText }; steg(0);
      const g = lagrat[n];
      try {
        const r = n[0] === "k" ? await sokKommun(o, steg) : n[0] === "t" ? await sokTrafikverket(id, steg) : await sokLan(id);
        const kanda = new Set((g?.alla || []).map(x => x.lank)), nya = g?.tid ? r.alla.filter(x => x.klass === "skog" && !kanda.has(x.lank)).map(x => x.lank) : [];
        lagrat[n] = { tid: Date.now(), sidor: r.sidor, nav: r.nav?.length ? r.nav : g?.nav, alla: r.alla.filter(x => x.klass !== "stad").map(({ lankar, ...x }) => x), nya: [...new Set([...(g?.nya || []), ...nya])] };
      } catch { lagrat[n] = { ...(g || { alla: [] }), tid: g?.tid || 0, fel: true } }
      sparaSamrad(); markeraSamrad(); if (aktivVy === "samrad") vySamrad();
    }
  })().finally(() => { synkar = null; synkText = ""; if (aktivVy === "samrad") vySamrad() });
  return synkar;
}
function markeraSamrad() {
  const b = document.querySelector("#meny [data-vy=samrad]"), n = kalloNycklar().reduce((s, k) => s + (lagrat[k]?.nya?.length || 0), 0);
  b.querySelector(".siffra")?.remove(); if (n) b.append(h("span", { class: "siffra" }, String(n)));
}
const MAN = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
function sistaDag(t) {
  const m = /senast\s+(?:den\s+)?(\d{1,2})\s+([a-z]+)\s+(\d{4})/i.exec(t), i = m ? MAN.indexOf(m[2].toLowerCase()) : -1;
  return i < 0 ? null : new Date(+m[3], i, +m[1], 23, 59);
}
let kommunlista = null, skogAntal = {};
function vySamrad() {
  const n = kalloNycklar(), idag = idagISO(), klara = n.filter(k => lagrat[k]?.tid), felande = n.filter(k => lagrat[k]?.fel);
  const alla = [...new Map(n.flatMap(k => (lagrat[k]?.alla || []).map(x => ({ ...x, ny: lagrat[k].nya?.includes(x.lank) }))).map(x => [x.lank, x])).values()].filter(x => !x.period || x.period.slut >= idag)
    .sort((a, b) => (a.period?.slut || "9").localeCompare(b.period?.slut || "9"));
  const rorSkog = alla.filter(x => x.klass === "skog"), oklara = alla.filter(x => x.klass === "oklart");
  const info = h("span", { class: "liten", role: "status" });
  const falt1 = h("input", { placeholder: "Skriv en kommun", "aria-label": "Lägg till kommun", autocomplete: "off", style: "flex:1;min-width:0" }); falt1.setAttribute("list", "kommunlista");
  const dl = h("datalist", { id: "kommunlista" }), kortnamn = s => s.replace(/ (kommun|stad)$/i, "");
  const fyll = () => dl.replaceChildren(...(kommunlista || []).map(k => h("option", { value: kortnamn(k.namn) })));
  if (kommunlista) fyll(); else hamta("/api/kommuner").then(l => { kommunlista = l.sort((a, b) => a.namn.localeCompare(b.namn, "sv")); fyll() }, x => info.textContent = x.message);
  const laggTill = e => { e.preventDefault(); const t = falt1.value.trim().toLowerCase(), k = kommunlista?.find(x => [kortnamn(x.namn).toLowerCase(), x.namn.toLowerCase(), kortnamn(x.namn).toLowerCase().replace(/s$/, "")].includes(t));
    if (!k) { info.textContent = kommunlista ? "Hittar ingen kommun med det namnet. Välj i listan." : "Kommunlistan hämtas, försök igen."; return }
    if (orter.some(o => o.kod === k.kod)) { falt1.value = ""; return } if (orter.length >= 8) { info.textContent = "Du kan vakta åtta kommuner." ; return }
    orter.push({ kod: k.kod, namn: k.namn }); minne.spara("orter", orter); falt1.value = ""; vySamrad(); synka2().then(() => synka2()) };
  const post = x => { const p = x.period, slut = p && new Date(p.slut + "T23:59"), start = p?.start && new Date(p.start + "T00:00"), kvar = p && Math.ceil((slut - new Date()) / 864e5), sen = start && start > new Date();
    return h("li", {}, h("div", { class: "arende" }, !p ? h("span", { class: "dagar ute" }, "Se datum") : sen ? h("span", { class: "dagar lugn" }, "Snart") : brick({ kvar }),
      h("span", { class: "m" }, h("b", {}, x.ny ? h("span", { class: "t r" }, "Nytt") : null, x.titel), h("span", { class: "liten", style: "display:block" }, `${p?.typ || "Kungörelse"}, ${x.vem}. ${!p ? "" : start ? `${dag(start)} till ${dag(slut)}.` : `Svara senast ${dag(slut)}.`}`), h("br"),
        lank("Läs underlaget", x.lank), h("button", { type: "button", class: "bak", style: "margin-left:16px", on: { click: () => vyYttrande({ typ: x.typ, projekt: x.titel, nr: x.nr, till: x.epost }) } }, "Skriv yttrande")))) };
  visaVy("samrad", h("h1", {}, "Samråd är din chans att påverka"), h("p", {}, "Välj orter i hela landet. Appen letar efter avverkningar och samråd som rör skog, och hoppar över resten."),
    h("div", { class: "val" }, orter.map(o => h("button", { type: "button", "aria-label": "Ta bort " + o.namn, title: "Ta bort", on: { click: () => { orter = orter.filter(x => x !== o); minne.spara("orter", orter); markeraSamrad(); vySamrad() } } }, kortnamn(o.namn) + "  ×"))),
    h("form", { style: "display:flex;gap:8px", on: { submit: laggTill } }, falt1, dl, h("button", { class: "knapp", style: "width:auto;margin:0" }, "Vakta")), info,
    orter.length ? [
      h("h2", {}, "I skogen"), h("ul", { class: "varden" }, orter.map(o => { const rad = h("li", {}, h("b", {}, kortnamn(o.namn)), " ", h("span", {}, "räknar"));
        const visa = d => rad.replaceChildren(h("b", {}, kortnamn(o.namn)), ` ${d.avv} ${d.avv === 1 ? "avverkning" : "avverkningar"} och ${d.sam} samråd på sex veckor `, h("button", { type: "button", class: "bak", on: { click: () => { $("ort").value = kortnamn(o.namn); vyNara(); arkLage("halv"); $("sok").requestSubmit() } } }, "Sök på kartan"));
        if (skogAntal[o.kod]) visa(skogAntal[o.kod]); else hamta("/api/kommunskog?kod=" + o.kod).then(d => visa(skogAntal[o.kod] = d), x => rad.lastChild.textContent = x.message); return rad })),
      h("h2", {}, "Byggen som hotar skog"), h("p", { class: "liten", id: "synk", role: "status" }, synkText || (klara.length ? `${klara.reduce((s, k) => s + (lagrat[k].sidor || 0), 0)} sidor genomsökta.` : "")),
      h("div", { class: "val" }, synkar ? null : h("button", { type: "button", on: { click: () => { synka2(true); vySamrad() } } }, "Uppdatera"),
        alla.some(x => x.ny) ? h("button", { type: "button", on: { click: () => { n.forEach(k => { if (lagrat[k]) lagrat[k].nya = [] }); sparaSamrad(); markeraSamrad(); vySamrad() } } }, "Markera som sett") : null),
      rorSkog.length ? h("ul", { class: "kort" }, rorSkog.map(post)) : synkar ? null : h("p", {}, "Inga öppna samråd som rör skog hittades just nu."),
      oklara.length ? h("details", {}, h("summary", {}, `Kan röra skog, kolla själv (${oklara.length})`), h("ul", { class: "kort" }, oklara.map(post))) : null,
      felande.length ? h("p", { class: "obs" }, "Kunde inte läsa: " + felande.map(k => k[0] === "k" ? orter.find(o => o.kod === k.slice(1))?.namn : (k[0] === "t" ? "Trafikverket, " : "Länsstyrelsen ") + LANEN[k.slice(1)]).join(", ") + ".") : null,
      h("p", { class: "liten" }, "Appen läser webbplatser automatiskt och kan missa eller misstolka. Kontrollera alltid datumet i underlaget.")] : h("p", { class: "obs" }, "Lägg till din första ort så börjar appen leta."),
    h("button", { type: "button", class: "knapp ljus", on: { click: () => vyYttrande({}) } }, "Skriv ett yttrande om något annat"));
  if (orter.length && !synkar && n.some(k => gammalt(k) && !lagrat[k]?.fel)) synka2();
}
function vyYttrande(start) {
  arkLage("full"); let b;
  const upp = () => b.uppdatera(), f = (t, e, k, o) => falt(t, e, k, { ...o, on: { input: upp } });
  const [lt, typ] = falt("Vem ska ha yttrandet?", "", "select", { on: { change: upp } });
  Object.entries(mejl.MOTTAGARE).forEach(([k, v]) => typ.append(new Option(v[0], k))); typ.value = start.typ || "trafikverket";
  const [lp, projekt] = f("Vad gäller det?", "Projektets namn", "input", { value: start.projekt || "" }), [ln, nr] = f("Ärendenummer", "Står i underlaget", "input", { value: start.nr || "" }),
    [l1, plats] = f("Hur berörs du och platsen?", "", "textarea"), [l2, saknas] = f("Vad saknas eller är fel i underlaget?", "En art, en bäck, en stig, ett bättre alternativ. Det väger tyngst.", "textarea"),
    [l3, forslag] = f("Vad vill du i stället?", "", "textarea"), [l4, namn] = f("Ditt namn", "", "input", { autocomplete: "name", value: minne.las("namn", "") });
  let forra = null;
  b = brevRuta(() => { const till = typ.value === start.typ && start.till || mejl.MOTTAGARE[typ.value][1]; forra = till;
    return mejl.yttrande({ typ: typ.value, till, projekt: projekt.value.trim(), nr: nr.value.trim(), plats: plats.value.trim(), saknas: saknas.value.trim(), forslag: forslag.value.trim(), namn: namn.value.trim() }) }, undefined, null, false, true);
  typ.addEventListener("change", () => { b.el[0].querySelector("input").value = forra });
  visaVy("yttrande", h("button", { type: "button", class: "bak", on: { click: () => vySamrad() } }, "Tillbaka"), h("h1", {}, "Skriv ett yttrande"),
    h("p", { class: "liten" }, "Använd adressen i underlaget om den är en annan än den som står här."), lt, lp, ln, l1, l2, l3, l4, b.el);
  vy.scrollTop = 0;
}

// ---------- Vy: Vakta ----------
let omr = minne.las("omraden", []), ritning = null, push = null, nya = 0;
const omrLager = L.layerGroup().addTo(karta), skiss = L.layerGroup().addTo(karta);
const sparaOmr = () => minne.spara("omraden", omr);
const latlng = ring => ring.map(p => [p[1], p[0]]);
function ritaOmr() {
  omrLager.clearLayers();
  for (const o of omr) omrLager.addLayer(L.polygon(latlng(o.ring), { color: "#12402f", weight: 2, dashArray: "7 6", fillOpacity: .03, interactive: false }));
  nya = omr.reduce((n, o) => n + (o.nytt?.length || 0), 0);
  const b = document.querySelector("#meny [data-vy=vakta]"); b.querySelector(".siffra")?.remove();
  if (nya) b.append(h("span", { class: "siffra" }, String(nya)));
}
const anrop = async (vag, d) => { const r = await fetch("/api/vakt/" + vag, d ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) } : {});
  let s; try { s = await r.json() } catch { throw new Error("Oväntat svar från servern.") } if (!r.ok) throw new Error(s.fel || "Något gick fel."); return s };
const skal = () => omr.map(({ id, namn, ring, lan }) => ({ id, namn, ring, lan }));

// Leta efter nytt när appen öppnas
async function kollaOmr() {
  if (!omr.length) return;
  try {
    const d = await anrop("kolla", { omraden: skal() });
    for (const x of d.omraden) { const o = omr.find(y => y.id === x.id); if (!o || x.fel) continue;
      if (o.sedda) o.nytt = [...(o.nytt || []), ...x.arenden.filter(a => !o.sedda.includes(a.id)).map(a => ({ text: a.text, lank: a.lank }))].slice(-30);
      o.sedda = [...new Set([...x.arenden.map(a => a.id), ...(o.sedda || [])])].slice(0, 400); }
    sparaOmr(); ritaOmr(); if (aktivVy === "vakta") vyVakta();
  } catch {}
}
const prenumeration = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription() ?? null;
async function synka() { push = await prenumeration(); if (push) await anrop("spara", { endpoint: push.endpoint, omraden: skal() }) }
async function slaPa(info) {
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error(/iphone|ipad/i.test(navigator.userAgent) ? "På Iphone: tryck på Dela, välj Lägg till på hemskärmen och öppna Skogsvakt därifrån. Försök sedan igen." : "Den här webbläsaren kan inte ta emot notiser.");
    if (await Notification.requestPermission() !== "granted") throw new Error("Du har inte tillåtit notiser. Ändra det i webbläsarens inställningar för sidan.");
    const s = await anrop("status"); if (!s.notiser) throw new Error("Notiser är inte påslagna på servern än. Nytt visas så länge när du öppnar appen.");
    await navigator.serviceWorker.register("/sw.js"); const reg = await navigator.serviceWorker.ready;
    const rå = Uint8Array.from(atob(s.nyckel.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
    push = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: rå });
    await synka(); vyVakta();
  } catch (x) { info.textContent = x.message }
}
async function stangAv() { const p = await prenumeration(); if (p) { try { await anrop("sluta", { endpoint: p.endpoint }) } catch {} await p.unsubscribe() } push = null; vyVakta() }

function cirkel(la, lo, km) {
  const ut = []; for (let i = 0; i <= 32; i++) { const v = i / 32 * 2 * Math.PI; ut.push([lo + km / 111.32 / Math.cos(la * Math.PI / 180) * Math.sin(v), la + km / 111.32 * Math.cos(v)]) }
  ut[32] = ut[0]; return ut;
}
function slutaRita() { ritning = null; skiss.clearLayers(); document.body.classList.remove("ritar") }
function borjaRita(sort) {
  avmarkera(); slutaRita(); ritning = { sort, p: [], km: 2 }; document.body.classList.add("ritar"); arkLage("halv");
  if (sort === "punkt") { const c = karta.getCenter(); if (!mobil.matches) ritning.p = [[c.lat, c.lng]] }
  vyRita();
}
karta.on("click", e => {
  if (!ritning) return;
  const p = [e.latlng.lat, e.latlng.lng];
  if (ritning.sort === "punkt") ritning.p = [p]; else if (ritning.p.length < 60) ritning.p.push(p);
  vyRita();
});
function vyRita() {
  const t = ritning, pkt = t.sort === "punkt";
  skiss.clearLayers();
  for (const p of t.p) skiss.addLayer(L.circleMarker(p, { radius: 6, color: "#12402f", weight: 2, fillColor: "#f5b52e", fillOpacity: 1, interactive: false }));
  const ring = !t.p.length ? null : pkt ? cirkel(t.p[0][0], t.p[0][1], t.km) : t.p.length > 2 ? [...t.p, t.p[0]].map(p => [p[1], p[0]]) : null;
  if (ring) skiss.addLayer(L.polygon(latlng(ring), { color: "#12402f", fillColor: "#f5b52e", fillOpacity: .25, interactive: false }));
  else if (t.p.length > 1) skiss.addLayer(L.polyline(t.p, { color: "#12402f", interactive: false }));
  const info = h("p", { class: "liten", role: "status" });
  const namn = h("input", { value: t.namn || "", maxLength: 60, placeholder: "Till exempel Storskogen", on: { input: e => t.namn = e.target.value } });
  const lanval = h("select", { on: { change: e => t.lan = e.target.value } }, new Option("Nej", ""), Object.entries(LANEN).map(([k, v]) => new Option("Ja, i " + v, k, false, k === t.lan)));
  visaVy("rita", h("button", { type: "button", class: "bak", on: { click: () => { slutaRita(); vyVakta() } } }, "Avbryt"),
    h("h1", {}, pkt ? "Tryck på kartan" : "Rita ditt område"), h("p", {}, pkt ? "Välj platsen du vill vakta." : t.p.length < 3 ? `Tryck ut hörnen på kartan, ett i taget. ${t.p.length} av minst 3.` : "Lägg till fler hörn eller spara."),
    pkt ? h("label", { class: "falt" }, "Så långt runt om", h("select", { on: { change: e => { t.km = +e.target.value; vyRita() } } }, [[1, "1 km"], [2, "2 km"], [5, "5 km"], [10, "10 km"], [20, "20 km"]].map(([v, n]) => new Option(n, v, false, v === t.km))))
      : t.p.length ? h("button", { type: "button", class: "knapp ljus", on: { click: () => { t.p.pop(); vyRita() } } }, "Ångra senaste hörnet") : null,
    ring ? [h("label", { class: "falt" }, "Namn", namn), h("label", { class: "falt" }, "Vakta även länsstyrelsens kungörelser?", lanval),
      h("button", { type: "button", class: "knapp", on: { click: async () => {
        const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
        if (Math.max(...xs) - Math.min(...xs) > 1.5 || Math.max(...ys) - Math.min(...ys) > .7) { info.textContent = "Området är för stort. Rita ett mindre."; return }
        omr.push({ id: String(Date.now()), namn: (t.namn || "").trim() || "Mitt område", ring, lan: t.lan || "", sedda: null, nytt: [] });
        sparaOmr(); slutaRita(); ritaOmr(); vyVakta(); kollaOmr(); try { await synka() } catch (x) { $("lage").textContent = x.message }
      } } }, "Vakta området"), info] : null);
}
function vyVakta() {
  const info = h("p", { class: "liten", role: "status" });
  visaVy("vakta", h("h1", {}, "Få veta när något händer"), h("p", {}, "Välj skog att vakta. Du får veta när en avverkning eller ett samråd anmäls där."),
    omr.length < 5 ? [h("button", { type: "button", class: "knapp", on: { click: () => borjaRita("punkt") } }, "Vakta runt en punkt"), h("button", { type: "button", class: "knapp ljus", on: { click: () => borjaRita("yta") } }, "Rita ett område")] : h("p", { class: "liten" }, "Du vaktar fem områden, som är det mesta."),
    omr.length ? [h("h2", {}, "Områden du vaktar"), h("ul", { class: "lista" }, omr.map(o => h("li", { style: "padding:12px 0" }, h("b", {}, o.namn), o.lan ? h("span", { class: "liten" }, ` och kungörelser i ${LANEN[o.lan]}`) : null,
      o.nytt?.length ? [h("ul", { class: "varden" }, o.nytt.map(n => h("li", {}, h("i", { class: "prick" }), n.lank ? lank(n.text, n.lank) : n.text))), h("button", { type: "button", class: "bak", style: "margin-right:18px", on: { click: () => { o.nytt = []; sparaOmr(); ritaOmr(); vyVakta() } } }, "Markera som sett")] : h("p", { class: "liten" }, "Inget nytt."),
      h("button", { type: "button", class: "bak", style: "margin-right:18px", on: { click: () => { arkLage("halv"); zoomaTill(latlng(o.ring)) } } }, "Visa på kartan"),
      h("button", { type: "button", class: "bak", on: { click: async () => { if (!confirm(`Sluta vakta ${o.namn}?`)) return; omr = omr.filter(x => x !== o); sparaOmr(); ritaOmr(); vyVakta(); try { await synka() } catch (x) { $("lage").textContent = x.message } } } }, "Sluta vakta")))),
      h("h2", {}, "Notiser"), push ? [h("p", {}, "Notiser är på. Vi letar efter nytt två gånger om dagen."), h("button", { type: "button", class: "knapp ljus", on: { click: stangAv } }, "Stäng av notiser")]
        : [h("p", {}, "Slå på så får du en notis även när appen är stängd."), h("button", { type: "button", class: "knapp", on: { click: () => slaPa(info) } }, "Slå på notiser")], info,
      h("p", { class: "liten" }, "När notiser är på sparas dina områden på Skogsvakts server, utan namn eller e-post. De tas bort när du stänger av.")] : null);
}

// ---------- Vy: Så gör du ----------
function vyOm() {
  const fraga2 = (q, ...svar) => h("details", { class: "ruta" }, h("summary", {}, q), svar.map(x => h("p", {}, x)));
  visaVy("om", h("h1", {}, "Så skyddar du skogen"), h("p", {}, "Tre steg från karta till mejl."),
    h("ol", { class: "steg stora" }, h("li", {}, h("b", {}, "Hitta en skog"), " På kartan är röda ytor anmälda för avverkning och gula på samråd."), h("li", {}, h("b", {}, "Samla fakta"), " Se arterna i appen. Gå gärna ut och leta fler, och rapportera i Artportalen med exakt plats."), h("li", {}, h("b", {}, "Säg ifrån"), " Appen skriver mejlet. Du läser, lägger till bilagan och skickar.")),
    fraga2("Vad händer när skog ska avverkas?", "Markägaren anmäler till Skogsstyrelsen och får normalt börja efter sex veckor. Från 2027 väntas tiden bli kortare.", "Allmänheten bjuds inte in, men du kan lämna uppgifter. Ingen måste svara dig, så var konkret: vilken art, var och när."),
    fraga2("Vad är ett samråd inför bygge?", "När en väg eller detaljplan planeras ska synpunkter redovisas och bemötas. Du får inte alltid som du vill, men de måste ta ställning. Svara skriftligt och i tid."),
    fraga2("Vad väger tyngst?", "Nya fakta. Ett eget fynd med exakt plats är värt mer än hundra arga brev. Följ allemansrätten när du letar, och var saklig mot markägaren."),
    fraga2("Hur får jag appen i telefonen?", "Iphone: tryck på Dela och sedan Lägg till på hemskärmen.", "Android: öppna menyn och välj Installera app."),
    h("h2", {}, "Källor"), h("p", { class: "liten" }, "Avverkningar och samråd: Skogsstyrelsen. Arter: SLU Artdatabanken. Skyddad natur: Naturvårdsverket. Kungörelser: länsstyrelserna. Skogsvakt är ideell och ger inte juridisk rådgivning. Genom att använda Skogsvakt godkänner du ", lank("Artdatabankens villkor", "https://www.artdatabanken.se/en/tjanster-och-miljodata/oppna-data-och-apier/terms-and-conditions-for-the-apis/"), "."));
}

arkLage("halv"); location.hash === "#vakta" ? vyVakta() : vyNara(); ritaOmr(); ladda(); kollaOmr();
markeraSamrad(); if (orter.some(o => gammalt("k" + o.kod))) setTimeout(() => synka2(), 4000);
prenumeration().then(p => { push = p; if (p && aktivVy === "vakta") vyVakta() }).catch(() => {});
