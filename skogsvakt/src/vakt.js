// Vaktade områden och notiser. Sparas i Cloudflare KV (bindningen VAKT).
// Notiserna är tomma: telefonen hämtar själv texten från /api/vakt/nytt.
const PUSH = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
const svar = (d, status = 200) => Response.json(d, { status, headers: { "Cache-Control": "no-store" } });
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const text = s => new TextEncoder().encode(s);
const nyckelFor = async endpoint => "sub:" + b64(await crypto.subtle.digest("SHA-256", text(endpoint)));

function okEndpoint(e) {
  try { const u = new URL(e); return u.protocol === "https:" && !u.port && e.length < 1000 && PUSH.test(u.hostname) } catch { return false }
}
function stada(omraden, lanen) {
  if (!Array.isArray(omraden) || omraden.length > 5) return null;
  const ut = [];
  for (const o of omraden) {
    const r = o?.ring;
    if (!Array.isArray(r) || r.length < 4 || r.length > 80 || !r.every(p => Array.isArray(p) && p[0] > 9 && p[0] < 26 && p[1] > 54 && p[1] < 70)) return null;
    const xs = r.map(p => p[0]), ys = r.map(p => p[1]);
    if (Math.max(...xs) - Math.min(...xs) > 1.5 || Math.max(...ys) - Math.min(...ys) > .7) return null;
    ut.push({ id: String(o.id).slice(0, 40), namn: String(o.namn || "Område").slice(0, 60), lan: Object.hasOwn(lanen, o.lan) ? o.lan : "",
      ring: r.map(p => [+(+p[0]).toFixed(5), +(+p[1]).toFixed(5)]) });
  }
  return ut;
}

// Ärenden inom ett område de senaste 60 dagarna. Kastar fel om Skogsstyrelsen inte svarar.
async function arenden(o, sks) {
  const fran = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  // ArcGIS vill ha yttre ringar medurs
  let yta = 0; for (let i = 1; i < o.ring.length; i++) yta += (o.ring[i][0] - o.ring[i - 1][0]) * (o.ring[i][1] + o.ring[i - 1][1]);
  const ring = yta < 0 ? [...o.ring].reverse() : o.ring;
  const tjanster = [["Avverkningsanmalan/MapServer/0", "Avverktyp"], ...[0, 1, 2].map(n => ["Samrad/MapServer/" + n, "Samradsatgard"])];
  const alla = await Promise.all(tjanster.map(async ([t, falt]) => {
    const r = await fetch(`${sks}${t}/query`, { method: "POST", signal: AbortSignal.timeout(30000), body: new URLSearchParams({
      where: `Inkomdatum >= DATE '${fran}'`, geometry: JSON.stringify({ rings: [ring], spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryPolygon",
      inSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: `Beteckn,Kommun,AnmaldHa,${falt}`, returnGeometry: "false", f: "json" }) });
    const d = await r.json();
    if (!r.ok || d.error) throw new Error("Skogsstyrelsen svarar inte.");
    return (d.features || []).map(f => ({ id: f.attributes.Beteckn, typ: t[0] === "A" ? "avverkning" : "samråd", vad: f.attributes[falt] || "", kommun: f.attributes.Kommun || "", ha: f.attributes.AnmaldHa || 0 }));
  }));
  const m = new Map(); for (const a of alla.flat()) if (a.id) m.set(a.typ + a.id, { ...a, id: a.typ + a.id });
  return [...m.values()];
}

async function nyttI(o, sks, kungor) {
  const a = await arenden(o, sks);
  if (o.lan) for (const p of await kungor(o.lan))
    if (/synpunkt|yttra|samråd|ansökan|ansöker/i.test(p.titel + " " + p.text) && /skog|naturreservat|natura 2000|artskydd|biotop|strandskydd|vindkraft|täkt|torv|gruv|våtmark|naturvärde/i.test(p.titel + " " + p.text)) a.push({ id: p.lank, typ: "kungörelse", vad: p.titel, lank: p.lank });
  return a;
}
const mening = (a, o) => a.typ === "kungörelse" ? `Tyck till: ${a.vad}` : `${a.typ === "avverkning" ? "Ny avverkning" : "Nytt samråd"}${a.ha ? ` på ${String(Math.round(a.ha * 10) / 10).replace(".", ",")} hektar` : ""} vid ${o.namn}`;

async function vapid(kv) {
  let v = await kv.get("vapid", "json");
  if (!v) {
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    v = { publik: b64(await crypto.subtle.exportKey("raw", k.publicKey)), privat: await crypto.subtle.exportKey("jwk", k.privateKey) };
    await kv.put("vapid", JSON.stringify(v));
  }
  return v;
}
async function pusha(endpoint, v, hem) {
  const k = await crypto.subtle.importKey("jwk", v.privat, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const del = b64(text(JSON.stringify({ typ: "JWT", alg: "ES256" }))) + "." + b64(text(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: hem })));
  const sign = b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, text(del)));
  return fetch(endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(15000), headers: { TTL: "172800", Urgency: "normal", Authorization: `vapid t=${del}.${sign}, k=${v.publik}` } });
}

export async function vakt(vag, request, env, { SKS, LAN, kungor }) {
  const kv = env.VAKT, post = request.method === "POST", url = new URL(request.url);
  let d = {};
  if (post) {
    const t = await request.text();
    if (t.length > 40000) return svar({ fel: "För mycket data." }, 413);
    try { d = JSON.parse(t) || {} } catch { return svar({ fel: "Felaktig fråga." }, 400) }
  }
  if (vag === "status" && !post) return svar({ notiser: !!kv, nyckel: kv ? (await vapid(kv)).publik : null });

  // Används av appen när den är öppen. Sparar ingenting.
  if (vag === "kolla" && post) {
    const om = stada(d.omraden, LAN);
    if (!om) return svar({ fel: "Området är för stort eller felaktigt." }, 400);
    return svar({ omraden: await Promise.all(om.map(async o => {
      try { return { id: o.id, arenden: (await nyttI(o, SKS, kungor)).map(a => ({ ...a, text: mening(a, o) })) } } catch (e) { return { id: o.id, fel: String(e.message) } } })) });
  }
  if (!kv) return svar({ fel: "Notiser är inte påslagna på servern än." }, 503);

  if (post && ["spara", "nytt", "sluta"].includes(vag)) {
    if (!okEndpoint(d.endpoint)) return svar({ fel: "Den här webbläsaren stöds inte för notiser." }, 400);
    const key = await nyckelFor(d.endpoint);
    if (vag === "sluta") { await kv.delete(key); return svar({ ok: true }) }
    const gammal = await kv.get(key, "json");
    if (vag === "nytt") return svar({ rader: gammal?.nytt || [] });
    const om = stada(d.omraden, LAN);
    if (!om) return svar({ fel: "Området är för stort eller felaktigt." }, 400);
    if (!om.length) { await kv.delete(key); return svar({ ok: true }) }
    // det som redan finns ska inte ge notis
    for (const o of om) {
      const g = gammal?.omraden.find(x => x.id === o.id && x.lan === o.lan && JSON.stringify(x.ring) === JSON.stringify(o.ring));
      o.sedda = g ? g.sedda : await nyttI(o, SKS, kungor).then(a => a.map(x => x.id), () => null);
    }
    await kv.put(key, JSON.stringify({ endpoint: d.endpoint, omraden: om, nytt: gammal?.nytt || [], kollad: Date.now() }));
    return svar({ ok: true });
  }

  // Anropas två gånger om dagen från GitHub
  if (vag === "kontrollera" && !post) {
    const l = await kv.list({ prefix: "sub:", limit: 2, cursor: url.searchParams.get("cursor") || undefined });
    let skickade = 0, fel = 0;
    for (const { name } of l.keys) {
      const s = await kv.get(name, "json");
      if (!s || Date.now() - s.kollad < 6 * 36e5) continue;
      const rader = [];
      for (const o of s.omraden) try {
        const a = await nyttI(o, SKS, kungor);
        if (o.sedda) for (const x of a) if (!o.sedda.includes(x.id)) rader.push(mening(x, o));
        o.sedda = a.map(x => x.id).concat(o.sedda || []).filter((x, i, v) => v.indexOf(x) === i).slice(0, 400);
      } catch { fel++ }
      s.kollad = Date.now();
      if (rader.length) s.nytt = rader.slice(0, 20);
      await kv.put(name, JSON.stringify(s));
      if (rader.length) try {
        const r = await pusha(s.endpoint, await vapid(kv), url.origin);
        if (r.status === 404 || r.status === 410) await kv.delete(name); else if (r.ok) skickade++; else { fel++; console.error("push", r.status) }
      } catch { fel++ }
    }
    return svar({ cursor: l.list_complete ? null : l.cursor, antal: l.keys.length, skickade, fel });
  }
  return svar({ fel: "Finns inte." }, 404);
}
