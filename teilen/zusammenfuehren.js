// Führt die Liste auf dem Gerät mit der gemeinsamen Liste zusammen (reine Rechnung, ohne Netz).
//
// Drei Stände werden verglichen:
//   lokal – was gerade auf dem Gerät steht
//   basis – was beim letzten Abgleich überall gleich war (null = erster Abgleich)
//   fern  – was gerade in der Datenbank steht
// So ist klar, WER etwas geändert hat: Weicht "lokal" von "basis" ab, war es dieses Gerät.
const Zusammenfuehren = (() => {
  const text = (wert, max) => String(wert ?? "").slice(0, max);
  const felder = a => ({ name: text(a.name, 500), qty: text(a.qty, 200), cat: text(a.cat || "Sonstiges", 200), done: !!a.done });
  const FELDER = ["name", "qty", "cat", "done"];
  const schluessel = name => name.trim().toLowerCase();
  const davor = (a, b) => a.pos - b.pos || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // Längste Folge, die noch in der alten Reihenfolge steht. Alles andere wurde verschoben.
  function unbewegt(eintraege) {
    const laenge = [], zurueck = [];
    let ende = -1;
    eintraege.forEach((e, i) => {
      laenge[i] = 1; zurueck[i] = -1;
      for (let j = 0; j < i; j++) {
        if (davor(eintraege[j], e) < 0 && laenge[j] + 1 > laenge[i]) { laenge[i] = laenge[j] + 1; zurueck[i] = j; }
      }
      if (ende < 0 || laenge[i] > laenge[ende]) ende = i;
    });
    const ids = new Set();
    for (let i = ende; i >= 0; i = zurueck[i]) ids.add(eintraege[i].id);
    return ids;
  }

  function reihenfolgeVereinen(lokal, basis, fern) {
    if (!fern) return lokal;
    const vorrang = basis && !gleich(lokal, basis) ? lokal : fern;   // hier umsortiert? Dann gilt das
    const andere = vorrang === lokal ? fern : lokal;
    return [...vorrang, ...andere.filter(k => !vorrang.includes(k))];
  }

  /**
   * lokal: { artikel: [...], reihenfolge: [...] }
   * basis und fern: { artikel: { id: {name, qty, cat, done, pos} }, reihenfolge: [...] | null }
   */
  return function zusammenfuehren(lokal, basis, fern) {
    const alt = (basis && basis.artikel) || {};
    const neu = fern.artikel;
    const stand = {};          // Ergebnis: id → Artikel mit Position
    const urspruenglich = {};  // zusätzliche Angaben und Schreibweise der id behalten

    // Erster Abgleich: Was mit gleichem Namen schon gemeinsam drauf steht, nicht doppelt eintragen
    const doppelt = new Set();
    if (!basis) {
      const vorhanden = new Map(Object.entries(neu).map(([id, a]) => [schluessel(a.name) + a.done, id]));
      lokal.artikel.forEach(a => {
        const id = String(a.id), f = felder(a);
        if (!neu[id] && vorhanden.has(schluessel(f.name) + f.done)) doppelt.add(id);
      });
    }

    const hier = [];
    lokal.artikel.forEach(a => {
      const id = String(a.id);
      if (doppelt.has(id) || urspruenglich[id]) return;
      if (alt[id] && !neu[id]) return;               // woanders gelöscht
      const f = felder(a);
      if (alt[id]) FELDER.forEach(k => { if (f[k] === alt[id][k]) f[k] = neu[id][k]; });   // hier nicht geändert
      urspruenglich[id] = a;
      stand[id] = f;
      hier.push(id);
    });

    // Positionen: unbewegte Artikel behalten die gemeinsame Position, neue und verschobene kommen dazwischen
    const fest = unbewegt(hier.filter(id => alt[id]).map(id => ({ id, pos: alt[id].pos })));
    const hinten = Math.max(0, ...Object.values(neu).map(a => a.pos));
    let eng = false;
    for (let i = 0; i < hier.length;) {
      if (fest.has(hier[i])) { stand[hier[i]].pos = neu[hier[i]].pos; i++; continue; }
      let bis = i;
      while (bis < hier.length && !fest.has(hier[bis])) bis++;
      const anzahl = bis - i;
      const links = i > 0 ? stand[hier[i - 1]].pos : null;
      const rechts = bis < hier.length ? neu[hier[bis]].pos : null;
      let start, schritt;
      if (links !== null && rechts !== null && rechts > links) { start = links; schritt = (rechts - links) / (anzahl + 1); }
      else if (links !== null) { start = rechts === null ? Math.max(links, hinten) : links; schritt = rechts === null ? 1 : 1e-3; }
      else if (rechts !== null) { start = rechts - anzahl - 1; schritt = 1; }
      else { start = hinten; schritt = 1; }
      if (schritt < 1e-6) eng = true;
      for (let n = 1; i < bis; i++, n++) stand[hier[i]].pos = start + schritt * n;
    }

    // Neues von den anderen (was hier gelöscht wurde, stand schon in der Basis)
    Object.keys(neu).forEach(id => { if (!stand[id] && !alt[id]) stand[id] = { ...neu[id] }; });

    const sortiert = Object.keys(stand).map(id => ({ id, pos: stand[id].pos })).sort(davor).map(e => e.id);
    if (eng) sortiert.forEach((id, i) => { stand[id].pos = i + 1; });   // zu wenig Platz: neu durchzählen

    const reihenfolge = reihenfolgeVereinen(lokal.reihenfolge, basis && basis.reihenfolge, fern.reihenfolge);
    return {
      liste: {
        artikel: sortiert.map(id => {
          const { pos, ...f } = stand[id];
          return { ...(urspruenglich[id] || { id }), ...f };
        }),
        reihenfolge,
      },
      stand: { artikel: stand, reihenfolge },
      hochladen: sortiert.filter(id => !neu[id] || [...FELDER, "pos"].some(k => stand[id][k] !== neu[id][k])),
      loeschen: Object.keys(neu).filter(id => !stand[id]),
      reihenfolgeNeu: !gleich(reihenfolge, fern.reihenfolge || []),
    };
  };
})();
if (typeof module !== "undefined") module.exports = Zusammenfuehren;   // nur für Tests
