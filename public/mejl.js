// Färdiga brev. Inget skickas härifrån: brevet öppnas i användarens egen mejlapp.
const rad = a => `- ${a.namn} (${[a.rl && "rödlistad " + a.rl, a.jur.kort.replace(", lägre skydd", "").toLowerCase().replace("eu-", "EU-").replace("strikt eu", "strikt EU"), ...a.nv.map(x => x.toLowerCase())].filter(Boolean).join(", ")}), ${a.bast.datum || "okänt datum"}, noggrannhet ${a.bast.osak} m`;
const tyngst = (a, b) => b.jur.styrka - a.jur.styrka || a.kat - b.kat || !!b.rl - !!a.rl || b.nv.length - a.nv.length;

export const ort = s => (s || "").toLowerCase().replace(/(^|[\s-])\p{L}/gu, x => x.toUpperCase());

export function tips({ p, o, samrad, arter, varden, NAMN, sett, namn, kopiaTill = [] }) {
  const bra = [...arter].filter(a => a.viktig && a.kat < 2 && !a.bast.osakerArt)
    .sort(tyngst);
  const inne = bra.filter(a => a.kat === 0).slice(0, 10), nara = bra.filter(a => a.kat === 1).slice(0, 5);
  const kartor = varden.filter(v => v.id !== "kskog").map(v => `- ${NAMN[v.id]} (${v.inne ? "överlappar" : "inom cirka 100 m"})`);
  const del = [];
  del.push(`Till Skogsstyrelsen\n\nHej!\n\nJag vill lämna uppgifter om naturvärden som rör ${samrad ? "samrådsärendet" : "avverkningsanmälan"} ${p.Beteckn || ""} i ${ort(p.Kommun) || "kommunen"} (omkring ${o.lat.toFixed(5)}, ${o.lon.toFixed(5)} i WGS 84).`);
  if (sett) del.push("Mina egna iakttagelser:\n" + sett);
  if (inne.length) del.push("Arter som är rapporterade inom området:\n" + inne.map(rad).join("\n"));
  if (nara.length) del.push("Arter som är rapporterade inom 200 m från området:\n" + nara.map(rad).join("\n"));
  if (bra.length) del.push("Artuppgifterna kommer från SLU Artdatabanken.");
  else del.push("Jag hittar inga säkra fynd av naturvårdsarter i öppna databaser. Det kan bero på att området inte är inventerat.");
  if (kartor.length) del.push("Enligt öppna kartor från Skogsstyrelsen och Naturvårdsverket:\n" + kartor.join("\n"));
  const stark = bra.filter(a => a.jur.styrka > 1);
  if (stark.length) del.push(`Särskilt skyddade av artskyddsförordningen är ${stark.slice(0, 6).map(a => a.namn).join(", ")}. Skälen finns i bilagan.`);
  const atg = samrad ? "åtgärden" : "avverkningen";
  del.push(`Jag ber er att, med stöd av 12 kap. 6 § eller 26 kap. miljöbalken:\n- i första hand förbjuda ${atg}\n- i andra hand besluta om den hänsyn som behövs för att skydda naturvärdena\n- kräva en artinventering innan tiden går ut. Det är den som vill ${samrad ? "utföra åtgärden" : "avverka"} som ska visa att reglerna följs.\n\nJag ber er också att kontrollera skyddsklassade arter som inte visas öppet, och att meddela mig vad ni beslutar.`);
  const er = { lst: "- Länsstyrelsen: Se över om arterna kräver dispens eller tillsyn enligt artskyddsförordningen, och om området bör skyddas.",
    kommun: `- Kommunen: Lämna synpunkter till Skogsstyrelsen. Pröva om området kan bli kommunalt naturreservat, och stoppa ${atg} om marken är er.`,
    nsf: "- Naturskyddsföreningen: Kan ni eller er lokala krets inventera området, yttra er och vid behov överklaga?" };
  const kop = ["lst", "kommun", "nsf"].filter(k => kopiaTill.includes(k)).map(k => er[k]);
  if (kop.length) del.push("Till er som får kopia:\n" + kop.join("\n"));
  del.push("Bilaga: artlista med alla fynd (PDF)");
  del.push("Vänliga hälsningar\n" + (namn || "[Ditt namn]"));
  return { till: "skogsstyrelsen@skogsstyrelsen.se", amne: `Uppgifter om naturvärden, ärende ${p.Beteckn || ""}`, text: del.join("\n\n") };
}

export function overklaga({ p, samrad, arter, sett, namn, frist }) {
  const bra = arter.filter(a => a.viktig && a.kat < 2 && !a.bast.osakerArt).sort(tyngst), atg = samrad ? "åtgärden" : "avverkningen";
  const grupper = new Map(); for (const a of bra.slice(0, 10)) grupper.set(a.jur.skal, [...(grupper.get(a.jur.skal) || []), a]);
  const noll = frist.slut && frist.kvar <= 0;
  return { till: "skogsstyrelsen@skogsstyrelsen.se", amne: `Överklagande, ärende ${p.Beteckn || ""}`, text: [
    frist.tillstand ? "Till [domstolen som anges i beslutet], via Skogsstyrelsen" : "Till mark- och miljödomstolen, via Skogsstyrelsen",
    `Överklagat beslut\nÄrende ${p.Beteckn || ""}, ${ort(p.Kommun)}. ` + (noll ? `[Välj det som stämmer: Skogsstyrelsen har inte ingripit inom sex veckor från att anmälan kom in, vilket motsvarar ett beslut (nollbeslut, jämför MÖD 2021:11). / Skogsstyrelsens beslut den ...]` : "Skogsstyrelsens beslut den [datum], som innebär att [vad beslutet innebär]."),
    `Yrkanden\n1. Att domstolen genast, i väntan på dom, förbjuder ${atg} och allt arbete som hör till den.\n2. Att beslutet upphävs och att ${atg} förbjuds.\n3. I andra hand att ärendet går tillbaka till Skogsstyrelsen för utredning, eller att hänsyn föreskrivs.`,
    "Rätt att överklaga (16 kap. 12 och 13 §§ miljöbalken)\n[Föreningens namn och organisationsnummer. Att den är ideell, har naturskydd som huvudsyfte, har varit verksam i Sverige i minst tre år och har minst 100 medlemmar eller allmänhetens stöd. Privatperson: hur du berörs direkt.]",
    "I rätt tid\n[När och hur du fick veta om beslutet.]",
    "Skäl\n" + [...[...grupper].map(([s, l]) => `${l.map(rad).join("\n")}\n${s}`), sett && "Egna iakttagelser: " + sett,
      "[Beskriv med egna ord vad Skogsstyrelsen har missat, efter att ha läst handlingarna. Till exempel: Arten X nämns inte, och ingen inventering har gjorts.]",
      "Den som vill avverka ska visa att reglerna följs och ha den kunskap som behövs (2 kap. 1 och 2 §§ miljöbalken)."].filter(Boolean).join("\n\n"),
    "Varför det brådskar\nEn avverkning går inte att göra ogjord. Ett tillfälligt stopp väger lätt mot att naturvärdena förstörs innan målet är prövat.",
    "Bilagor\n1. Artlista med alla fynd (PDF)\n2. [Det överklagade beslutet eller anmälan]\n3. [Föreningens stadgar, verksamhetsberättelse, medlemsantal och beslut om vem som företräder den]",
    `${namn || "[Namn]"}\n[Adress, telefon och e-post]`].join("\n\n") };
}

const kort = ({ p, o, samrad, arter, sett }) => {
  const inne = arter.filter(a => a.viktig && a.kat === 0 && !a.bast.osakerArt).sort((a, b) => !!b.rl - !!a.rl);
  return [`Det gäller ${samrad ? "samrådsärende" : "avverkningsanmälan"} ${p.Beteckn || ""} i ${ort(p.Kommun)}${p.AnmaldHa ? `, ${String(p.AnmaldHa).replace(".", ",")} hektar` : ""} (${o.lat.toFixed(5)}, ${o.lon.toFixed(5)}).`,
    inne.length ? `I området är bland annat ${inne.slice(0, 6).map(a => a.namn + (a.rl ? ` (${a.rl})` : "")).join(", ")} rapporterade. Alla fynd finns i bilagan.` : "", sett ? "Mina egna iakttagelser:\n" + sett : ""].filter(Boolean).join("\n\n");
};
export function politiker(d) {
  const { p, vem, namn } = d, till = { kommun: d.kommunEpost || "", riksdag: "", regering: "li.registrator@regeringskansliet.se" }[vem];
  const be = { kommun: "Jag ber er i fullmäktige och kommunstyrelsen att:\n- ta reda på om kommunen äger eller kan köpa marken\n- pröva om området kan bli kommunalt naturreservat\n- yttra er till Skogsstyrelsen\n- berätta vad ni tänker göra.",
    riksdag: "Jag vet att du inte kan avgöra ett enskilt ärende. Men det visar vad dagens regler leder till. Jag vill veta:\n- hur du vill skydda skogar med höga naturvärden\n- om du vill ställa en fråga till ansvarig minister\n- hur du ser på planerna på kortare väntetid före avverkning.",
    regering: "Jag vet att ni inte kan styra ett enskilt ärende. Jag ber er ta med exemplet i arbetet med skogspolitiken och svara på:\n- hur skogar med höga naturvärden ska hinna upptäckas innan de avverkas\n- hur Sverige ska nå målen om skyddad skog." }[vem];
  return { till, amne: d.samrad ? `Skog hotas i ${ort(p.Kommun)}` : `Skog hotas av avverkning i ${ort(p.Kommun)}`, text: `Hej!\n\nJag skriver för att en skog jag bryr mig om ${d.samrad ? "kan påverkas av en åtgärd som är anmäld för samråd hos Skogsstyrelsen" : "är anmäld för avverkning"}.\n\n${kort(d)}\n\n${be}\n\nVänliga hälsningar\n${namn || "[Ditt namn]"}` };
}
export function bolag(d) {
  const s = d.samrad;
  return { till: "", amne: `Synpunkter på planerad ${s ? "åtgärd i skog" : "avverkning"}, ${d.p.Beteckn || ""}`, text: `Hej!\n\nJag har sett att ni är inblandade i en planerad ${s ? "åtgärd i skog" : "avverkning"} och vill lämna synpunkter innan den börjar.\n\n${kort(d)}\n\nJag ber er att:\n- ${s ? "avstå från åtgärden" : "inte avverka området"}, eller pausa tills naturvärdena är inventerade\n- berätta vilken naturvärdesbedömning ni har gjort\n- svara på om ni är certifierade enligt FSC eller PEFC, och hur ${s ? "åtgärden" : "avverkningen"} stämmer med de reglerna.\n\nVänliga hälsningar\n${d.namn || "[Ditt namn]"}` };
}

export function media(d) {
  const { p, frist, samrad, namn, varden, NAMN } = d, v = varden.filter(x => x.inne && x.id !== "kskog").map(x => NAMN[x.id].toLowerCase().replace("natura", "Natura"));
  return { till: "", amne: `Nyhetstips: skog i ${ort(p.Kommun)} kan ${samrad ? "påverkas" : "avverkas"}`, text: ["Hej!", `En skog i ${ort(p.Kommun)} ${samrad ? "är anmäld för samråd hos Skogsstyrelsen" : "är anmäld för avverkning"}${frist.kvar > 0 ? ` och kan ${samrad ? "påverkas" : "avverkas"} från omkring ${frist.slut.toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" })}` : ""}.`, kort(d),
    v.length ? `Enligt myndigheternas kartor berörs: ${v.join(", ")}.` : "", "Anmälan är offentlig, så ni kan begära ut handlingarna från Skogsstyrelsen och fråga hur de har bedömt naturvärdena. Artlistan bifogas.", "Jag svarar gärna på frågor. Svara på det här mejlet.", `Vänliga hälsningar\n${namn || "[Ditt namn]"}`].filter(Boolean).join("\n\n") };
}

export function handlingar({ p, samrad, namn }) {
  return { till: "skogsstyrelsen@skogsstyrelsen.se", amne: `Begäran om allmän handling, ärende ${p.Beteckn || ""}`,
    text: `Hej!\n\nJag vill ta del av handlingarna i ärende ${p.Beteckn || ""} (${ort(p.Kommun)}): ${samrad ? "samrådsanmälan" : "avverkningsanmälan"}, karta, planerad natur- och kulturmiljöhänsyn och eventuella beslut.\n\nSkicka dem gärna digitalt. Meddela mig först om det kostar något.\n\nVänliga hälsningar\n${namn || "[Ditt namn]"}` };
}

export const MOTTAGARE = {
  trafikverket: ["Trafikverket (väg eller järnväg)", "trafikverket@trafikverket.se", true],
  kommun: ["Kommunen (detaljplan)", "", true],
  bolag: ["Företag (täkt, vindkraft med mera)", "", true],
  lansstyrelse: ["Länsstyrelsen", "", false] };

export function yttrande({ typ, till, projekt, nr, plats, saknas, forslag, namn }) {
  const d = [`Hej!\n\nHär är mina synpunkter på ${projekt || "[projektets namn]"}${nr ? ", ärende " + nr : ""}.`];
  if (plats) d.push("Så berörs jag och platsen:\n" + plats);
  if (saknas) d.push("Det här saknas eller är fel i underlaget:\n" + saknas);
  if (forslag) d.push("Jag föreslår:\n" + forslag);
  d.push(MOTTAGARE[typ]?.[2] ? "Jag vill att synpunkterna redovisas och bemöts, och att jag får veta när svaret är klart." : "Jag vill att synpunkterna vägs in i beslutet, och att jag får veta när det är fattat.");
  d.push("Vänliga hälsningar\n" + (namn || "[Ditt namn]"));
  return { till, amne: `Synpunkter: ${projekt || "samråd"}${nr ? ", " + nr : ""}`, text: d.join("\n\n") };
}

const e = encodeURIComponent, adr = l => l.map(x => e(x).replace("%40", "@")).join(",");
export const lank = m => `mailto:${adr([m.till])}?${m.kopia?.length ? (m.hemlig ? "bcc=" : "cc=") + adr(m.kopia) + "&" : ""}subject=${e(m.amne)}&body=${e(m.text.replace(/\r?\n/g, "\r\n"))}`;
// Webbmejl, för den som inte har någon mejlapp på datorn
export const webb = { Gmail: m => `https://mail.google.com/mail/?view=cm&fs=1&to=${e(m.till)}&${m.hemlig ? "bcc" : "cc"}=${e((m.kopia || []).join(","))}&su=${e(m.amne)}&body=${e(m.text)}`,
  Outlook: m => `https://outlook.live.com/mail/0/deeplink/compose?to=${e(m.till)}&${m.hemlig ? "bcc" : "cc"}=${e((m.kopia || []).join(","))}&subject=${e(m.amne)}&body=${e(m.text)}` };
