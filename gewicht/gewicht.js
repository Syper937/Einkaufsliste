// Gewichtsverlauf: Daten und Abgleich. Er gehört zum Konto, nicht zum Haushalt – niemand sonst sieht ihn.
// Aufbau: { "2026-12-29": 82.4, … } – je Tag ein Wert in Kilogramm
// Braucht anmeldung.js, freigaben.js, abgleich.js und kueche.js (für den Vergleich).
const Gewicht = (() => {
  const APP = "gewicht";
  const { gleich } = Kueche;

  // Jedes Konto hat seinen eigenen Speicherplatz auf dem Gerät
  const platz = (art = "") => `gewicht${art}-${Anmeldung.sitzung().nutzer}`;
  const lesen = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

  const laden = () => (Anmeldung.sitzung() && lesen(platz())) || {};
  function speichern(werte) {
    localStorage.setItem(platz(), JSON.stringify(werte));
    Abgleich.bald();
  }

  /** Alle Einträge nach Datum, der älteste zuerst */
  const sortiert = werte => Object.keys(werte).sort().map(datum => ({ datum, kg: werte[datum] }));

  /** "82,4" oder "82.4" → 82.4 · null, wenn es kein sinnvolles Gewicht ist */
  function zahl(text) {
    const t = text.trim().replace(/\s*kg$/i, "").replace(",", ".");
    if (!/^\d{1,3}(\.\d+)?$/.test(t)) return null;
    const kg = Math.round(Number(t) * 10) / 10;
    return kg >= 20 && kg <= 400 ? kg : null;
  }
  const kgText = kg => kg.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const heute = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const datumText = (datum, optionen = { day: "numeric", month: "long", year: "numeric" }) =>
    new Date(datum + "T12:00").toLocaleDateString("de-DE", optionen);

  // Gerät, letzter Abgleich und Datenbank vergleichen. Geändert schlägt gelöscht.
  function zusammen(lokal, basis, fern) {
    const alt = basis || {}, stand = {};
    new Set([...Object.keys(fern), ...Object.keys(lokal)]).forEach(tag => {
      const l = lokal[tag], a = alt[tag], f = fern[tag];
      if (l && f) stand[tag] = a && l === a ? f : l;
      else if (!a || (l || f) !== a) stand[tag] = l || f;
    });
    return stand;
  }

  Abgleich.teil(async (haushalt, nochGueltig) => {
    if (!Freigaben.darf(APP)) return;
    const nutzer = Anmeldung.sitzung().nutzer;
    const zeilen = await Anmeldung.datenbank(`weight_log?select=data&user_id=eq.${nutzer}`);
    if (!nochGueltig()) return;
    const fern = zeilen.length ? zeilen[0].data : {};
    const lokal = lesen(platz());
    // Fehlt eine Seite ganz, nie als "alles gelöscht" deuten
    const basis = lokal && zeilen.length ? lesen(platz("-basis")) : null;
    const stand = zusammen(lokal || {}, basis, fern);
    const neu = !lokal || !gleich(stand, lokal);
    const { gemeinsamSchreiben, melden } = Abgleich.werkzeug;
    const basisPlatz = platz("-basis");
    gemeinsamSchreiben({ [basisPlatz]: fern, ...(neu && { [platz()]: stand }) });
    if (neu) melden("gewicht-abgeglichen");
    if (!gleich(stand, fern)) {
      await Anmeldung.datenbank("weight_log?on_conflict=user_id", "POST", [{ user_id: nutzer, data: stand }]);
      gemeinsamSchreiben({ [basisPlatz]: stand });
    }
  });

  return { APP, laden, speichern, sortiert, zahl, kgText, heute, datumText, zusammen };
})();
