// Führt Rezepte und Essensplan vom Gerät mit dem gemeinsamen Stand zusammen (reine Rechnung, ohne Netz).
// Wie bei der Einkaufsliste werden drei Stände verglichen: lokal, basis (letzter Abgleich) und fern.
const Kueche = (() => {
  const TAGE = ["montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag"];

  // Vergleich ohne Rücksicht auf die Reihenfolge der Felder (die Datenbank sortiert sie um)
  const ordnen = x => Array.isArray(x) ? x.map(ordnen)
    : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map(k => [k, ordnen(x[k])])) : x;
  const gleich = (a, b) => JSON.stringify(ordnen(a)) === JSON.stringify(ordnen(b));

  const rezept = r => ({
    titel: String(r.titel || "Ohne Namen"), portionen: r.portionen || 1,
    zutaten: r.zutaten || [], schritte: r.schritte || [], quelle: r.quelle || "",
    fotos: (r.fotos || []).map(String),
  });
  const tag = t => ({ text: (t && t.text) || "", rezepte: ((t && t.rezepte) || []).map(String) });

  // Listen von Nummern: was einer dazugetan oder weggenommen hat, gilt; beide Änderungen bleiben erhalten
  function listen(lokal, basis, fern) {
    if (gleich(lokal, basis)) return fern;
    if (gleich(fern, basis)) return lokal;
    return [...fern.filter(x => !basis.includes(x) || lokal.includes(x)),
            ...lokal.filter(x => !basis.includes(x) && !fern.includes(x))];
  }
  function felder(lokal, basis, fern, alsListe) {
    const e = {};
    Object.keys(lokal).forEach(k => {
      e[k] = k === alsListe ? listen(lokal[k], basis[k], fern[k]) : gleich(lokal[k], basis[k]) ? fern[k] : lokal[k];
    });
    return e;
  }

  /** lokal: [Rezept, …] · basis und fern: { id: Rezept } · basis null = erster Abgleich */
  function rezepte(lokal, basis, fern, neueId) {
    const stand = {}, liste = [], alt = basis || {};
    const da = new Set();
    const dazu = (id, daten, vorlage) => { stand[id] = daten; const { beispiel, ...rest } = vorlage; liste.push({ ...rest, ...daten }); };

    lokal.forEach(r => {
      const id = String(r.id), f = rezept(r);
      if (da.has(id)) return;
      da.add(id);
      if (r.beispiel) {                                   // das Beispielrezept wird nicht geteilt
        if (basis || !Object.keys(fern).length) liste.push(r);
      } else if (alt[id]) {
        if (fern[id]) dazu(id, felder(f, alt[id], fern[id], "fotos"), r);
        else if (!gleich(f, alt[id])) dazu(id, f, r);     // woanders gelöscht, hier aber geändert: behalten
      } else if (fern[id] && !basis && !gleich(f, fern[id])) {
        dazu(id, fern[id], r);                            // erster Abgleich, zwei Fassungen: beide behalten
        const kopie = neueId();
        dazu(String(kopie), { ...f, titel: f.titel + " (zweite Fassung)" }, { ...r, id: kopie });
      } else dazu(id, f, r);
    });
    Object.keys(fern).forEach(id => {
      if (da.has(id)) return;
      if (alt[id] && gleich(fern[id], alt[id])) return;   // hier gelöscht
      dazu(id, fern[id], { id });
    });
    return {
      liste, stand,
      hochladen: Object.keys(stand).filter(id => !fern[id] || !gleich(stand[id], fern[id])),
      loeschen: Object.keys(fern).filter(id => !stand[id]),
    };
  }

  /** lokal, basis, fern: { montag: { text, rezepte: [id, …] }, … } */
  function plan(lokal, basis, fern) {
    const stand = {}, ergebnis = { ...lokal };            // andere (alte) Einträge bleiben, wie sie sind
    TAGE.forEach(k => {
      const l = tag(lokal[k]), f = tag(fern[k]);
      if (basis) stand[k] = felder(l, tag(basis[k]), f, "rezepte");
      else stand[k] = {                                   // erster Abgleich: beides zusammen aufschreiben
        text: !l.text.trim() || f.text.includes(l.text.trim()) ? f.text : !f.text.trim() ? l.text : f.text + "\n" + l.text,
        rezepte: [...f.rezepte, ...l.rezepte.filter(id => !f.rezepte.includes(id))],
      };
      delete ergebnis[k];
      if (stand[k].text.trim() || stand[k].rezepte.length) ergebnis[k] = stand[k];
    });
    return { plan: ergebnis, stand, hochladen: TAGE.filter(k => !gleich(stand[k], tag(fern[k]))) };
  }

  const fotosVon = stand => new Set(Object.values(stand).flatMap(r => r.fotos || []));

  return { rezept, tag, rezepte, plan, gleich, fotosVon };
})();
if (typeof module !== "undefined") module.exports = Kueche;   // nur für Tests
