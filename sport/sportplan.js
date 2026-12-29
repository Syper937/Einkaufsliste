// Sportplan: Daten und Abgleich. Er gehört zum Konto, nicht zum Haushalt – niemand sonst sieht ihn.
// Aufbau: { id: { tag: "montag", sport: "Laufen", zeit: "18:00", dauer: 45, notiz: "" }, … }
// Braucht anmeldung.js, freigaben.js, abgleich.js und kueche.js (für den Vergleich).
const Sportplan = (() => {
  const APP = "sportplan";
  const TAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  const SCHLUESSEL = TAGE.map(t => t.toLowerCase());
  const { gleich } = Kueche;

  // Jedes Konto hat seinen eigenen Speicherplatz auf dem Gerät
  const platz = (art = "") => `sportplan${art}-${Anmeldung.sitzung().nutzer}`;
  const lesen = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

  const laden = () => (Anmeldung.sitzung() && lesen(platz())) || {};
  function speichern(eintraege) {
    localStorage.setItem(platz(), JSON.stringify(eintraege));
    Abgleich.bald();
  }

  /** Einträge eines Tages: erst nach Uhrzeit, ohne Uhrzeit ans Ende */
  function amTag(eintraege, tag) {
    return Object.entries(eintraege).map(([id, e]) => ({ id, ...e })).filter(e => e.tag === tag)
      .sort((a, b) => (a.zeit || "99").localeCompare(b.zeit || "99") || a.sport.localeCompare(b.sport, "de"));
  }
  const heute = () => (new Date().getDay() + 6) % 7;   // 0 = Montag

  // Gerät, letzter Abgleich und Datenbank vergleichen. Geändert schlägt gelöscht.
  function zusammen(lokal, basis, fern) {
    const alt = basis || {}, stand = {};
    new Set([...Object.keys(fern), ...Object.keys(lokal)]).forEach(id => {
      const l = lokal[id], a = alt[id], f = fern[id];
      if (l && f) stand[id] = a && gleich(l, a) ? f : l;
      else if (!a || !gleich(l || f, a)) stand[id] = l || f;
    });
    return stand;
  }

  Abgleich.teil(async (haushalt, nochGueltig) => {
    if (!Freigaben.darf(APP)) return;
    const nutzer = Anmeldung.sitzung().nutzer;
    const zeilen = await Anmeldung.datenbank(`sport_plan?select=data&user_id=eq.${nutzer}`);
    if (!nochGueltig()) return;
    const fern = zeilen.length ? zeilen[0].data : {};
    const lokal = lesen(platz());
    // Fehlt eine Seite ganz, nie als "alles gelöscht" deuten
    const basis = lokal && zeilen.length ? lesen(platz("-basis")) : null;
    const stand = zusammen(lokal || {}, basis, fern);
    const neu = !lokal || !gleich(stand, lokal);
    const { gemeinsamSchreiben, melden } = Abgleich.werkzeug;
    gemeinsamSchreiben({ [platz("-basis")]: fern, ...(neu && { [platz()]: stand }) });
    if (neu) melden("sportplan-abgeglichen");
    if (!gleich(stand, fern)) {
      const basisPlatz = platz("-basis");
      await Anmeldung.datenbank("sport_plan?on_conflict=user_id", "POST", [{ user_id: nutzer, data: stand }]);
      gemeinsamSchreiben({ [basisPlatz]: stand });
    }
  });

  return { APP, TAGE, SCHLUESSEL, laden, speichern, amTag, heute, zusammen };
})();
