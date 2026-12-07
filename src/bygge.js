// Samråd inför bygge: läser Trafikverkets projektsidor (alla län) och kommuners dialogsidor.
// En sida i taget, så att varje anrop blir litet.
const TRV = { blekinge: "blekinge", dalarna: "dalarnas", gotland: "gotlands", gavleborg: "gavleborgs", halland: "hallands", jamtland: "jamtlands", jonkoping: "jonkopings", kalmar: "kalmar",
  kronoberg: "kronobergs", norrbotten: "norrbottens", skane: "skane", stockholm: "stockholms", sodermanland: "sodermanlands", uppsala: "uppsala", varmland: "varmlands", vasterbotten: "vasterbottens",
  vasternorrland: "vasternorrlands", vastmanland: "vastmanlands", "vastra-gotaland": "vastra-gotalands", orebro: "orebro", ostergotland: "ostergotlands" };
// Lägg till fler kommuner här. "pagar" är texten som visar att ett samråd är öppet.
const KOMMUNER = { uppsala: [{ namn: "Uppsala kommun", epost: "uppsala.kommun@uppsala.se", bas: "https://www.uppsala.se", lista: "/kommun-och-politik/publikationer/?typeid=156", vag: "/kommun-och-politik/publikationer/dialog/", pagar: "Pågående dialog" }] };

const MAN = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
const M = `(${MAN.join("|")})`;
const ENT = { amp: "&", quot: '"', lt: "<", gt: ">", nbsp: " ", ndash: "–", mdash: "–", aring: "å", auml: "ä", ouml: "ö", Aring: "Å", Auml: "Ä", Ouml: "Ö", eacute: "é", shy: "" };
export const rensa = t => t.replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&#x([0-9a-f]{1,5});/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&([a-z]+);/gi, (h, n) => ENT[n] ?? h).replace(/\s+/g, " ").trim();
const iso = (d, m, y) => { const i = MAN.indexOf(m.toLowerCase()); return d >= 1 && d <= 31 && i >= 0 ? `${y}-${String(i + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null };

// Hittar den period som går ut härnäst. idag: "2026-12-07"
export function period(text, idag) {
  const ut = [], nara = /samråd|granskning|synpunkt|yttra|tycka till|dialog/i;
  const lagg = (m, start, slut) => {
    if (!slut || slut < idag || (start && start > slut)) return;
    const fore = text.slice(Math.max(0, m.index - 90), m.index), efter = text.slice(m.index + m[0].length, m.index + m[0].length + 90);
    if (!nara.test(fore + " " + efter) || /informationsmöte|öppet hus|byggstart|byggtid/i.test(fore.slice(-40))) return;
    const i = Math.max(...[...fore.matchAll(/samråd/gi)].map(x => x.index), -1), j = Math.max(...[...fore.matchAll(/granskning/gi)].map(x => x.index), -1);
    ut.push({ start, slut, typ: j > i ? "Granskning" : i >= 0 ? "Samråd" : /granskning/i.test(efter) && !/samråd/i.test(efter) ? "Granskning" : "Samråd" });
  };
  for (const m of text.matchAll(new RegExp(`(\\d{1,2})(?:\\s+${M})?(?:\\s+(\\d{4}))?\\s*(?:[-–—]|till(?: och med)?|t\\.?o\\.?m\\.?)\\s*(?:den\\s+)?(\\d{1,2})\\s+${M}\\s+(\\d{4})`, "gi"))) {
    let y = +(m[3] || m[6]); const man = m[2] || m[5];
    if (!m[3] && MAN.indexOf(man.toLowerCase()) > MAN.indexOf(m[5].toLowerCase())) y--;   // 4 december–15 januari 2027
    lagg(m, iso(+m[1], man, y), iso(+m[4], m[5], m[6]));
  }
  for (const m of text.matchAll(/(\d{4}-\d{2}-\d{2})\s*[-–—]\s*(\d{4}-\d{2}-\d{2})/g)) lagg(m, m[1], m[2]);
  for (const m of text.matchAll(new RegExp(`(?:senast|fram till|till och med|avslutas)\\s+(?:den\\s+)?(\\d{1,2})\\s+${M}\\s+(\\d{4})`, "gi"))) lagg(m, null, iso(+m[1], m[2], m[3]));
  ut.sort((a, b) => a.slut.localeCompare(b.slut) || !!b.start - !!a.start);
  return ut[0] || null;
}

async function hamta(url, vard) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Skogsvakten (https://skogsvakten.pages.dev)" }, cf: { cacheTtl: 10800, cacheEverything: true } });
  if (!r.ok || (r.url && new URL(r.url).hostname !== vard)) throw new Error("svarade " + r.status);
  return r.text();
}
function lankar(html, vag) {
  const ut = new Map();
  for (const m of html.matchAll(/<a\b[^>]*href="([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const p = m[1].replace(/^https:\/\/[^/]+/, "").replace(/\/?$/, "/");
    if (!p.startsWith(vag) || !/^[a-z0-9-]+\/$/i.test(p.slice(vag.length))) continue;
    const t = rensa(m[2]), g = ut.get(p);
    if (!g || t.length > g.titel.length) ut.set(p, { vag: p, titel: t, pos: g ? g.pos : m.index });
  }
  return [...ut.values()];
}
const trv = lan => ({ namn: "Trafikverket", epost: "trafikverket@trafikverket.se", bas: "https://www.trafikverket.se", lista: `/vara-projekt/projekt-i-${TRV[lan]}-lan/`, vag: `/vara-projekt/projekt-i-${TRV[lan]}-lan/`, typ: "trafikverket" });
const kallor = lan => [trv(lan), ...(KOMMUNER[lan] || []).map(k => ({ ...k, typ: "kommun" }))];

async function lista(k) {
  const html = await hamta(k.bas + k.lista, new URL(k.bas).hostname), l = lankar(html, k.vag);
  if (!k.pagar) return l.slice(0, 80);
  return l.filter((x, i) => rensa(html.slice(x.pos, l[i + 1]?.pos ?? x.pos + 4000)).includes(k.pagar));
}

// Används av vakten: öppna samråd om skog i länets kommuner
export async function oppnaKommun(lan) {
  const ut = [];
  for (const k of KOMMUNER[lan] || []) try { for (const x of (await lista(k)).slice(0, 5)) {
    const kropp = (await hamta(k.bas + x.vag, new URL(k.bas).hostname)).replace(/^[\s\S]*?<body/i, "<body");
    if (klass(x.titel, innehall(kropp)) === "skog") ut.push({ titel: x.titel, text: "samråd skog", lank: k.bas + x.vag });
  } } catch (e) { console.error(k.namn, String(e)) }
  return ut;
}

// Skogen är fokus. "skog" visas, "oklart" ligger hopfällt, "stad" visas inte alls.
const SKOG = /(?<![\p{L}])(skog|skogen|skogar|skogs(mark|område|parti|dunge|bryn|miljö|bruk|bilväg)\p{L}*|\p{L}+skog(en|ar|arna)?|naturmark\p{L}*|naturvärde\p{L}*|nyckelbiotop\p{L}*|biotopskydd\p{L}*|naturreservat\p{L}*|natura 2000|strandskydd\p{L}*|artskydd\p{L}*|fridlyst\p{L}*|rödlistad\p{L}*|våtmark\p{L}*|sumpskog\p{L}*|avverk\p{L}*|vindkraft\p{L}*|bergtäkt\p{L}*|grustäkt\p{L}*|täktverksamhet|torvtäkt\p{L}*|gruv(a|an|drift|verksamhet))(?![\p{L}])/giu;
const STAD = /kvarter|innerstad|centrum|centrala|city|torget|parkeringshus|tomtindelning|fastighetsindelning|stadsplan|rivning|påbyggnad|bottenvåning|stationsområde|planskild|plattform|broreparation|växelbyte|spårbyte|räcke/i;
export function klass(titel, text) {
  const n = new Set((text.match(SKOG) || []).map(x => x.toLowerCase())).size, i = (titel.match(SKOG) || []).length;
  if (n >= 2 || i) return "skog";
  return STAD.test(titel + " " + text.slice(0, 2500)) && !n ? "stad" : "oklart";
}
// sidans egentliga innehåll, utan meny och sidfot
const innehall = html => rensa((html.match(/<main[\s\S]*<\/main>/i) || [html.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ")])[0]);

// ---------- Valfri kommun: läser en sida i taget på kommunens egen webbplats ----------
const SKR = "https://catalog.skl.se/rowstore/dataset/ed60ba69-f267-4b63-9f62-840342ba29f6";
export async function kommuner() {
  const s = await Promise.all([0, 100, 200].map(async o => {
    const r = await fetch(`${SKR}?_limit=100&_offset=${o}`, { signal: AbortSignal.timeout(15000), cf: { cacheTtl: 86400, cacheEverything: true } });
    if (!r.ok) throw new Error("SKR " + r.status);
    return (await r.json()).results || [];
  }));
  return s.flat().map(x => ({ kod: String(x["läns-/kommunkod"] || "").padStart(4, "0"), namn: (x.namn || "").trim(), epost: (x["e-post"] || "").trim(), webb: (x.webbadress || "").trim() })).filter(x => /^\d{4}$/.test(x.kod));
}
function poang(text, vag, sida, titel) {
  const t = (text + " " + vag.replace(/[-/]/g, " ")).toLowerCase();
  if (/\.(pdf|docx?|xlsx?|zip|jpe?g|png)\/?$|logga in|mailto|e-tj[äa]nst|lediga jobb|english|samradsredog|samrådsredog/.test(t + vag)) return 0;
  if (/laga kraft|lagakraft|gällande|gallande|antagna|avslutad|arkiv|upphävd|bygglov|bostadsanpassning|förskol|fordon|felanm/.test(t)) return 0;
  let p = 0;
  if (/samr[åa]d|granskning/.test(t)) p = 10;
  else if (/(p[åa]g[åa]ende|aktuella|nya|kommande|p[åa] g[åa]ng).{0,20}plan|plan.{0,25}(p[åa]g[åa]ende|under arbete|p[åa] g[åa]ng)/.test(t)) p = 9;
  else if (/detaljplan/.test(t)) p = 7;
  else if (/tyck till|p[åa]verka|synpunkt|dialog/.test(t)) p = 5;
  else if (/samh[äa]llsplan|stadsplan|fysisk plan|[öo]versiktsplan|planarbete|planer och|samh[äa]llsutveckl|stadsutveckl|samh[äa]llsbygg/.test(t)) p = 4;
  else if (/bygga|bygg /.test(t)) p = 2;
  // plansidor som ligger under en lista över detaljplaner
  if (p < 8 && vag.startsWith(sida) && sida.length > 8 && /detaljplan|samråd|granskning|planer/i.test(titel)) p = 8;
  return p;
}
export async function kommunsida(q) {
  const kod = q.get("kod") || "", vag = q.get("sida") || "/";
  if (!/^\d{4}$/.test(kod) || !/^\/(?!\/)[\w\-./%~+,()åäöÅÄÖ]{0,400}$/.test(vag) || vag.includes("..")) return Response.json({ fel: "Felaktig fråga." }, { status: 400 });
  try {
    const k = (await kommuner()).find(x => x.kod === kod), bas = k && new URL(k.webb.startsWith("http") ? k.webb : "https://" + k.webb);
    if (!bas || !/^[a-z0-9.åäö-]+\.se$/i.test(bas.hostname)) return Response.json({ fel: "Kommunens webbplats är okänd." }, { status: 404 });
    const ren = h => h.replace(/^www\./, ""), url = `https://${bas.hostname}${vag}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Skogsvakten (https://skogsvakten.pages.dev)" }, cf: { cacheTtl: 21600, cacheEverything: true } });
    const slut = new URL(r.url || url);
    if (!r.ok || ren(slut.hostname) !== ren(bas.hostname) || !/html/.test(r.headers.get("Content-Type") || "")) throw new Error("svarade " + r.status);
    const html = (await r.text()).slice(0, 900000), kropp = html.replace(/^[\s\S]*?<body/i, "<body"), text = rensa(kropp);
    const titel = rensa((kropp.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ""])[1]).slice(0, 160);
    const sida = slut.pathname.replace(/\.html?$|\/$/, "") + "/", ut = new Map();
    for (const m of kropp.matchAll(/<a\b[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      let u; try { u = new URL(m[1].replace(/&amp;/g, "&"), slut) } catch { continue }
      if (!/^https?:$/.test(u.protocol) || ren(u.hostname) !== ren(bas.hostname) || u.search || u.pathname === slut.pathname) continue;
      const v = decodeURI(u.pathname), t = rensa(m[2]).slice(0, 120), p = poang(t, v, sida, titel);
      if (p && p > (ut.get(v)?.p || 0)) ut.set(v, { vag: v, text: t, p });
    }
    const om = /detaljplan|samråd|granskning|översiktsplan|planprogram|planområde|vindkraft|täkt/i.test(titel + " " + decodeURI(slut.pathname).replace(/-/g, " ")) || /detaljplan/i.test(text.slice(0, 3000));
    return Response.json({ titel, lank: slut.href, vag: decodeURI(slut.pathname), period: om ? period(text, new Date().toISOString().slice(0, 10)) : null, klass: klass(titel, innehall(kropp)), lankar: [...ut.values()].sort((a, b) => b.p - a.p).slice(0, 40), epost: k.epost, typ: "kommun", vem: k.namn }, { headers: { "Cache-Control": "public, max-age=10800" } });
  } catch (e) { console.error("kommunsida", kod, vag, String(e)); return Response.json({ fel: "Sidan kunde inte läsas." }, { status: 502 }) }
}

export async function bygge(q) {
  const lan = q.get("lan"), nr = Number(q.get("kalla")), vag = q.get("sida");
  if (!Object.hasOwn(TRV, lan)) return Response.json({ fel: "Okänt län." }, { status: 400 });
  const alla = kallor(lan), head = { headers: { "Cache-Control": "public, max-age=3600" } };
  if (!q.has("kalla")) return Response.json({ kallor: alla.map(k => ({ namn: k.namn, typ: k.typ, sida: k.bas + k.lista })) }, head);
  const k = alla[nr];
  if (!k) return Response.json({ fel: "Okänd källa." }, { status: 400 });
  try {
    if (!vag) return Response.json({ sidor: (await lista(k)).map(({ vag, titel }) => ({ vag, titel })) }, head);
    if (!vag.startsWith(k.vag) || !/^[a-z0-9-]+\/$/i.test(vag.slice(k.vag.length))) return Response.json({ fel: "Felaktig sida." }, { status: 400 });
    const html = await hamta(k.bas + vag, new URL(k.bas).hostname), kropp = html.replace(/^[\s\S]*?<body/i, "<body"), text = rensa(kropp);
    const p = period(text, new Date().toISOString().slice(0, 10));
    const titel = rensa((kropp.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [, ""])[1]).slice(0, 160);
    return Response.json({ titel, lank: k.bas + vag, period: p,
      nr: (text.match(/TRV\s?\d{4}\/\d+/) || text.match(/PBN\s?\d{4}-\d+/) || [""])[0], klass: klass(titel, innehall(kropp)), epost: k.epost, typ: k.typ, vem: k.namn }, head);
  } catch (e) { console.error("bygge", k.namn, String(e)); return Response.json({ fel: `${k.namn} svarar inte just nu.` }, { status: 502 }) }
}
