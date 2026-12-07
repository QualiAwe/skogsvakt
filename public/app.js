import { hamta, artlista } from "./arter.js";
const $=id=>document.getElementById(id), panel=$("panel");
function el(tagg,text,klass){const e=document.createElement(tagg);if(text!=null)e.textContent=text;if(klass)e.className=klass;return e}
const dag=d=>d.toLocaleDateString("sv-SE",{day:"numeric",month:"long",year:"numeric"});
let vald=null, lager=null, fraga=0;

function valkommen(){panel.replaceChildren(el("h1","Skogsvakten"),
  el("p","Säg din mening innan det är för sent.","motto"),
  el("p","De orange ytorna på kartan är skog som anmälts för avverkning."),
  el("p","Klicka på en yta för att se hur lång tid som är kvar och vilka arter som har rapporterats där."),kalla())}
function kalla(){const p=el("p","Artdata kommer från SLU Artdatabanken, anmälningar från Skogsstyrelsen. Genom att använda Skogsvakten godkänner du ","dampad"),
  l=el("a","Artdatabankens villkor");l.href="https://www.artdatabanken.se/en/tjanster-och-miljodata/oppna-data-och-apier/terms-and-conditions-for-the-apis/";l.target="_blank";l.rel="noopener";
  p.append(l,".");return p}

function frist(inkom){
  const ny=inkom>=new Date(2027,0,1), d=new Date(inkom);d.setDate(d.getDate()+(ny?21:42));
  const kvar=Math.ceil((d-new Date())/864e5), e=el("div",null,"frist"+(kvar<=0?" sen":""));
  e.append(el("b",kvar>0?`${kvar} dagar kvar`:"Väntetiden har gått ut"),
    el("span",kvar>0?`Avverkningen får tidigast börja omkring ${dag(d)}.`:"Skogen kan redan vara avverkad."));
  if(ny)e.append(el("div","Nya regler från 2027, kontrollera fristen hos Skogsstyrelsen."));
  return e}
function artrad(a){
  const d=el("div",null,"art"),n=a.namn[0].toUpperCase()+a.namn.slice(1);
  d.append(el("b",n)," ");if(a.vet&&a.vet!==a.namn)d.append(el("i",a.vet));
  const t=el("div");if(a.rl)t.append(el("span","Rödlistad "+a.rl,"t r"));
  a.nv.forEach(x=>t.append(el("span",x,"t n")));a.skydd.forEach(x=>t.append(el("span",x,"t s")));
  d.append(t,el("div",[a.plats,(a.ar||"okänt år")+(a.gammalt?" (gammalt fynd)":""),
    a.osak==null?"okänd noggrannhet":`±${a.osak} m`,`${a.antal} fynd`].join(" · ")+(a.saker?"":" · osäker bestämning"),"dampad"));
  return d}
async function visa(f){
  const p=f.properties,min=++fraga,inkom=new Date(p.Inkomdatum);
  const huvud=[el("h1","Avverkning "+(p.Beteckn||"")),
    el("p",[p.Kommun,p.AnmaldHa!=null&&p.AnmaldHa.toLocaleString("sv-SE",{maximumFractionDigits:1})+" hektar",p.Avverktyp,p.Skogstyp].filter(Boolean).join(" · ")),
    ...(p.Inkomdatum?[el("p","Anmäld "+dag(inkom),"dampad"),frist(inkom)]:[])];
  panel.replaceChildren(...huvud,el("p","Hämtar arter … det kan ta en halv minut."));panel.scrollTop=0;
  let s;try{s=await artlista(f.geometry)}
  catch(x){if(min!==fraga)return;return panel.replaceChildren(...huvud,el("p",x.message,"obs"))}
  if(min!==fraga)return;
  const v=s.arter.filter(a=>a.viktig),o=s.arter.filter(a=>!a.viktig),
    inne=v.filter(a=>a.ordning<2),nara=v.filter(a=>a.ordning===2);
  panel.replaceChildren(...huvud);
  s.varningar.forEach(x=>panel.append(el("p",x,"obs")));
  if(!s.arter.length)panel.append(el("p","Inga fynd rapporterade. Det betyder oftast att ingen har letat, inte att inget finns.","obs"));
  else if(!v.length)panel.append(el("p","Inga rödlistade arter, naturvårdsarter eller skyddade arter bland fynden. Området kan vara dåligt inventerat.","obs"));
  if(inne.length)panel.append(el("h2",`Utpekade arter i området (${inne.length})`),...inne.map(artrad));
  if(nara.length)panel.append(el("h2",`Inom ${s.buffert} m utanför (${nara.length})`),...nara.map(artrad));
  if(o.length){const d=el("details");d.append(el("summary",`Övriga arter (${o.length})`),...o.map(artrad));panel.append(d)}
  panel.append(el("p","Skyddsklassade arter, som vissa rovfåglar, visas inte. Rödlistning är inte i sig ett juridiskt skydd.","dampad"),kalla())}

if(!window.L){panel.append(el("p","Kartan kunde inte laddas. Kontrollera internetanslutningen.","obs"))}else{
const karta=L.map("karta").setView([59.883,17.354],11);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap · Skogsstyrelsen · SLU Artdatabanken"}).addTo(karta);
const stil=f=>({color:f.properties.Beteckn===vald?"#8a1c10":"#b45309",weight:f.properties.Beteckn===vald?4:2,fillColor:"#f59e0b",fillOpacity:.4});
let omgang=0,vanta;
async function ladda(){
  const min=++omgang;
  if(karta.getZoom()<10){if(lager){lager.remove();lager=null}$("lage").textContent="Zooma in för att se avverkningar";return}
  $("lage").textContent="Hämtar …";
  try{const d=await hamta(`/api/anmalningar?bbox=${karta.getBounds().toBBoxString()}&dagar=${$("dagar").value}`);
    if(min!==omgang)return;
    d.features=d.features.filter(f=>f.geometry);
    if(lager)lager.remove();
    lager=L.geoJSON(d,{style:stil,onEachFeature:(f,l)=>l.on("click",()=>{vald=f.properties.Beteckn;lager.setStyle(stil);visa(f)})}).addTo(karta);
    $("lage").textContent=(d.exceededTransferLimit||d.properties?.exceededTransferLimit)?"För många, zooma in":`${d.features.length} anmälda ytor`}
  catch(x){if(min===omgang)$("lage").textContent=x.message}}
karta.on("moveend",()=>{clearTimeout(vanta);vanta=setTimeout(ladda,400)});
$("dagar").onchange=ladda;
$("har").onclick=()=>karta.locate({setView:true,maxZoom:12});
karta.on("locationerror",()=>$("lage").textContent="Kunde inte hitta din plats");
valkommen();
ladda()}
