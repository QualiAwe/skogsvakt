// Kontrollerade adresser, december 2026. Kommunerna hämtas från SKR:s öppna data.
import { hamta } from "./arter.js";
export const SKS = "skogsstyrelsen@skogsstyrelsen.se";
export const lst = k => k ? k.replace("-", "") + "@lansstyrelsen.se" : "";
const N = x => x + "@naturskyddsforeningen.se";
const NSF = { norrbotten: N("kansli.norrbotten"), vasterbotten: N("kansli.vasterbotten"), vasternorrland: N("kansli.mitt"), jamtland: N("kansli.mitt"), dalarna: N("kansli.gavledala"), gavleborg: N("kansli.gavledala"),
  orebro: N("kansli.orebro"), varmland: N("varmland"), stockholm: N("skog.stockholmlan"), kronoberg: N("kronoberg"), "vastra-gotaland": N("kansli.vast"), halland: N("kansli.vast") };
export const nsf = k => NSF[k] || N("info");
// Lokala medier per län: tidningar, SVT och Sveriges Radio
const S = x => x + "@svt.se", R = x => x + "@sverigesradio.se";
const MEDIER = {
  blekinge: [["Blekinge Läns Tidning", "77177@blt.se"], ["SVT Blekinge", S("blekinge")], ["P4 Blekinge", R("p4blekinge")]],
  dalarna: [["Falu-Kuriren", "tips@falukuriren.se"], ["Borlänge Tidning", "tips@borlangetidning.se"], ["Mora Tidning", "tips@moratidning.se"], ["Dala-Demokraten", "tips@daladem.se"], ["SVT Dalarna", S("dalarna")], ["P4 Dalarna", R("dalanytt")]],
  gotland: [["Helagotland", "tips@helagotland.se"], ["P4 Gotland", R("p4gotland")]],
  gavleborg: [["Gefle Dagblad", "tips@gd.se"], ["Arbetarbladet", "tips@arbetarbladet.se"], ["SVT Gävleborg", S("gavleborg")], ["P4 Gävleborg", R("p4gavleborg")]],
  halland: [["Hallandsposten", "tipsahp@hallandsposten.se"], ["SVT Halland", S("halland")], ["P4 Halland", R("p4halland")]],
  jamtland: [["Östersunds-Posten", "tips@op.se"], ["Länstidningen Östersund", "tips@ltz.se"], ["SVT Jämtland", S("jamtland")], ["P4 Jämtland", R("p4jamtland")]],
  jonkoping: [["Jönköpings-Posten", "tips@jp.se"], ["Smålands-Tidningen", "eksjored@smt.se"], ["SVT Jönköping", S("jonkoping")], ["P4 Jönköping", R("p4jonkoping")]],
  kalmar: [["Barometern", "tips@barometern.se"], ["SVT Småland", S("smaland")], ["P4 Kalmar", R("p4kalmar")]],
  kronoberg: [["Smålandsposten", "nyheter@smp.se"], ["SVT Småland", S("smaland")], ["P4 Kronoberg", R("p4kronoberg")]],
  norrbotten: [["Norrbottens-Kuriren", "redaktionen@kuriren.com"], ["SVT Norrbotten", S("norrbotten")], ["P4 Norrbotten", R("p4norrbotten")]],
  skane: [["Skånska Dagbladet", "redaktion@skd.se"], ["SVT Skåne", S("skane")], ["Ystads Allehanda", "red@ystadsallehanda.se"], ["P4 Malmöhus", R("p4malmohus")], ["P4 Kristianstad", R("p4kristianstad")]],
  stockholm: [["Norrtelje Tidning", "tipsa@norrteljetidning.se"], ["SVT Stockholm", S("stockholm")], ["P4 Stockholm", R("p4stockholm")]],
  sodermanland: [["Katrineholms-Kuriren", "tips@kkuriren.se"], ["SVT Sörmland", S("sormland")], ["P4 Sörmland", R("p4sormland")]],
  uppsala: [["Upsala Nya Tidning", "71611@unt.se"], ["Enköpings-Posten", "tips@eposten.se"], ["SVT Uppsala", S("uppsala")], ["P4 Uppland", R("p4uppland")]],
  varmland: [["Värmlands Folkblad", "redaktion@vf.se"], ["SVT Värmland", S("varmland")], ["P4 Värmland", R("p4varmland")]],
  vasterbotten: [["Västerbottens-Kuriren", "redaktion@vk.se"], ["SVT Västerbotten", S("vasterbotten")], ["P4 Västerbotten", R("p4vasterbotten")]],
  vasternorrland: [["Sundsvalls Tidning", "tips@st.nu"], ["SVT Västernorrland", S("vasternorrland")], ["P4 Västernorrland", R("p4vasternorrland")]],
  vastmanland: [["Vestmanlands Läns Tidning", "tips@vlt.se"], ["SVT Västmanland", S("vastmanland")], ["P4 Västmanland", R("p4vastmanland")]],
  "vastra-gotaland": [["Göteborgs-Posten", "tipsa@gp.se"], ["Borås Tidning", "tipsa@bt.se"], ["TTELA", "redaktionen@ttela.se"], ["SVT Väst", S("vast")], ["P4 Göteborg", R("p4goteborg")], ["P4 Väst", R("p4vast")], ["P4 Skaraborg", R("p4skaraborg")], ["P4 Sjuhärad", R("p4sjuharad")]],
  orebro: [["Nerikes Allehanda", "nyhet@na.se"], ["KT-Kuriren", "redaktion@kt-kuriren.se"], ["SVT Örebro", S("orebro")], ["P4 Örebro", R("p4orebro")]],
  ostergotland: [["Corren", "tipsa@corren.se"], ["Norrköpings Tidningar", "tipsa@nt.se"], ["SVT Öst", S("ost")], ["P4 Östergötland", R("p4ostergotland")]] };
export const medier = k => MEDIER[k] || [["SVT Nyheter", S("tipsaoss")]];
let minns = {};
export function kommun(p) {
  const kod = String(p.Kommunnr || "").padStart(4, "0"), nyckel = kod + p.Kommun;
  return minns[nyckel] ||= hamta("/api/kommun?" + new URLSearchParams({ kod, namn: p.Kommun || "" })).then(d => d.epost || "", () => { delete minns[nyckel]; return "" });
}
