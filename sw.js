// Speichert die App auf dem Handy zwischen, damit sie auch ohne Internet startet.
// Bei Änderungen an der App die Versionsnummer erhöhen.
const VERSION = "einkaufsliste-v26";
const DATEIEN = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-512.png", "schrift.woff", "liste/", "liste/index.html", "liste/menge.js", "rezepte/", "rezepte/index.html", "rezepte/erkennen.js", "rezepte/fotos.js", "rezepte/bildtext.js", "essensplan/", "essensplan/index.html", "konto/", "konto/index.html", "teilen/anmeldung.js", "teilen/freigaben.js", "sport/", "sport/index.html", "sport/sportplan.js", "gewicht/", "gewicht/index.html", "gewicht/gewicht.js", "gewicht/diagramm.js", "teilen/zusammenfuehren.js", "teilen/abgleich.js", "teilen/kueche.js", "teilen/kueche-abgleich.js"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(namen => Promise.all(namen.filter(n => n.startsWith("einkaufsliste-") && n !== VERSION).map(n => caches.delete(n))))
  );
  self.clients.claim();
});

// Erst im Netz nachsehen (für Updates), ohne Internet die gespeicherte Version nehmen
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  // Nur eigene Dateien speichern. Daten aus Supabase kommen immer frisch und gehören nicht in den Zwischenspeicher.
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(antwort => {
        const kopie = antwort.clone();
        caches.open(VERSION).then(c => c.put(e.request, kopie));
        return antwort;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
