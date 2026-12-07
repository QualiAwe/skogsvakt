// Visar notiser när något nytt händer i ett område du vaktar.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(clients.claim()));
self.addEventListener("push", e => e.waitUntil((async () => {
  let rader = [];
  try {
    const s = await self.registration.pushManager.getSubscription();
    const r = await fetch("/api/vakt/nytt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: s.endpoint }) });
    rader = (await r.json()).rader || [];
  } catch {}
  await self.registration.showNotification(rader.length > 1 ? `${rader.length} nyheter i skog du vaktar` : "Nytt i skog du vaktar", {
    body: rader.slice(0, 4).join("\n") || "Öppna Skogsvakten för att se vad som har hänt.", icon: "/ikon-192.png", tag: "vakt", lang: "sv" });
})()));
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(clients.openWindow("/#vakta")) });
