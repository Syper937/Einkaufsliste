// Welche besonderen Kacheln darf das angemeldete Konto sehen? Steht in der Supabase-Tabelle app_access.
// Das Ergebnis wird je Konto gemerkt, damit die Kacheln sofort und auch offline da sind.
// Hier geht es nur um die Anzeige. Die Daten selbst schützt die Datenbank.
const Freigaben = (() => {
  const SPEICHER = "einkaufsliste-freigaben";

  function darf(app) {
    const s = Anmeldung.sitzung();
    try {
      const f = JSON.parse(localStorage.getItem(SPEICHER));
      return !!s && f.nutzer === s.nutzer && f.apps.includes(app);
    } catch (e) { return false; }
  }

  async function holen() {
    const s = Anmeldung.sitzung();
    if (!s) return;
    try {
      const zeilen = await Anmeldung.datenbank(`app_access?select=app&user_id=eq.${s.nutzer}`);
      localStorage.setItem(SPEICHER, JSON.stringify({ nutzer: s.nutzer, apps: zeilen.map(z => z.app) }));
    } catch (e) {}   // ohne Netz gilt, was gemerkt ist
  }

  return { darf, holen };
})();
