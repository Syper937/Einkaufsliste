// Anmeldung bei Supabase – ohne Zusatzbibliothek.
// Adresse und Schlüssel dürfen öffentlich sein: Geschützt sind die Daten durch die
// Zugriffsregeln in der Datenbank (supabase/einkaufsliste.sql).
const Anmeldung = (() => {
  const URL_BASIS = "https://snrsrlodniwzbcrzckaq.supabase.co";
  const SCHLUESSEL = "sb_publishable_4lDeNwiThlb_UpcyNwqrRw_mCbJWzy2";
  const SPEICHER = "einkaufsliste-anmeldung";

  // Immer frisch lesen: Mehrere Seiten der App teilen sich die Anmeldung
  function sitzung() {
    try { return JSON.parse(localStorage.getItem(SPEICHER)); } catch (e) { return null; }
  }
  function merken(antwort) {
    localStorage.setItem(SPEICHER, JSON.stringify({
      token: antwort.access_token,
      erneuern: antwort.refresh_token,
      bis: Date.now() + (antwort.expires_in || 3600) * 1000,
      nutzer: antwort.user.id,
      email: antwort.user.email,
    }));
  }

  const auth = (pfad, daten, token) => fetch(`${URL_BASIS}/auth/v1/${pfad}`, {
    method: "POST",
    headers: { apikey: SCHLUESSEL, "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(daten),
  });

  /** Anmelden. Gibt eine Fehlermeldung zurück oder null, wenn es geklappt hat. */
  async function anmelden(email, passwort) {
    try {
      const antwort = await auth("token?grant_type=password", { email, password: passwort });
      if (antwort.ok) { merken(await antwort.json()); return null; }
      if (antwort.status === 429) return "Zu viele Versuche. Warte kurz und probiere es noch einmal.";
      if (antwort.status === 400) return "E-Mail oder Passwort stimmt nicht.";
      return `Die Anmeldung hat nicht geklappt (${antwort.status}).`;
    } catch (e) {
      return "Keine Verbindung. Prüfe dein Internet und versuche es erneut.";
    }
  }

  /** Meldet nur dieses Gerät ab. Die Liste bleibt auf dem Gerät. */
  function abmelden() {
    const s = sitzung();
    localStorage.removeItem(SPEICHER);
    if (s) auth("logout?scope=local", {}, s.token).catch(() => {});
  }

  /** Gültiger Zugang, bei Bedarf erneuert. null = nicht (mehr) angemeldet */
  async function token() {
    const s = sitzung();
    if (!s) return null;
    if (s.bis - 60000 > Date.now()) return s.token;
    const antwort = await auth("token?grant_type=refresh_token", { refresh_token: s.erneuern });
    const jetzt = sitzung();
    // Inzwischen abgemeldet, oder eine andere Seite der App war schneller
    if (!jetzt || jetzt.erneuern !== s.erneuern) return jetzt && jetzt.token;
    if (antwort.ok) { merken(await antwort.json()); return sitzung().token; }
    // Nur bei klarer Ablehnung abmelden, nicht bei einer Störung
    if (antwort.status === 400 || antwort.status === 401) { localStorage.removeItem(SPEICHER); return null; }
    throw new Error(`Anmeldung konnte nicht erneuert werden (${antwort.status})`);
  }

  /** Anfrage an die Datenbank */
  async function datenbank(pfad, methode = "GET", daten) {
    const t = await token();
    if (!t) throw new Error("Nicht angemeldet");
    const antwort = await fetch(`${URL_BASIS}/rest/v1/${pfad}`, {
      method: methode,
      cache: "no-store",
      headers: {
        apikey: SCHLUESSEL, Authorization: `Bearer ${t}`,
        "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: daten && JSON.stringify(daten),
    });
    if (!antwort.ok) throw new Error(`Die Datenbank meldet einen Fehler (${antwort.status})`);
    return methode === "GET" ? antwort.json() : null;
  }

  return { sitzung, anmelden, abmelden, datenbank };
})();
