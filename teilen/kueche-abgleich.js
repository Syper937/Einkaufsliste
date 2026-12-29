// Teilt Rezepte, Rezeptfotos und Essensplan im Haushalt. Hängt sich an abgleich.js an.
// Braucht außerdem anmeldung.js, kueche.js und ../rezepte/fotos.js.
(() => {
  const REZEPTE = "rezeptbuch", PLAN = "essensplan";
  const BASIS = "kueche-basis";           // Stand beim letzten Abgleich
  const FOTOS = "rezeptfotos";            // Ordner im Supabase-Speicher
  const stueckeln = (liste, n) => liste.length ? [liste.slice(0, n), ...stueckeln(liste.slice(n), n)] : [];
  const { lesen, gemeinsamSchreiben, alleZeilen, melden } = Abgleich.werkzeug;

  // Erst nur die Versionsnummern holen, dann die Rezepte, die sich geändert haben. Das spart viel Datenverkehr.
  async function rezepteHolen(haushalt, basis) {
    const versionen = await alleZeilen(`recipes?select=id,rev&household_id=eq.${haushalt}`);
    const daten = {}, rev = {}, fehlt = [];
    versionen.forEach(z => {
      if (basis && basis.rev[z.id] === z.rev && basis.rezepte[z.id]) { daten[z.id] = basis.rezepte[z.id]; rev[z.id] = z.rev; }
      else fehlt.push(z.id);
    });
    for (const ids of stueckeln(fehlt, 40)) {
      const zeilen = await Anmeldung.datenbank(
        `recipes?select=id,rev,data&household_id=eq.${haushalt}&id=in.(${Abgleich.werkzeug.inListe(ids)})`);
      zeilen.forEach(z => { daten[z.id] = Kueche.rezept(z.data); rev[z.id] = z.rev; });
    }
    return { daten, rev };
  }

  async function abgleichen(haushalt, nochGueltig) {
    const gemerkt = () => { const b = lesen(BASIS); return b && b.haushalt === haushalt ? b : null; };
    const [fern, tage] = await Promise.all([
      rezepteHolen(haushalt, gemerkt()),
      Anmeldung.datenbank(`meal_plan?select=day,data&household_id=eq.${haushalt}`),
    ]);
    const fernPlan = Object.fromEntries(tage.map(z => [z.day, Kueche.tag(z.data)]));

    // Ab hier ohne Pause bis zum Schreiben, damit keine Eingabe dazwischenkommt
    if (!nochGueltig()) return;
    const basis = gemerkt();
    const buch = lesen(REZEPTE), planHier = lesen(PLAN);
    const da = buch && Array.isArray(buch.rezepte);
    const vorher = da ? buch.rezepte : [];
    // Steht das Beispielrezept im Essensplan, zählt es als richtiges Rezept
    const imPlan = new Set(Object.values(planHier || {}).flatMap(t => ((t && t.rezepte) || []).map(String)));
    const lokal = vorher.map(r => r.beispiel && imPlan.has(String(r.id)) ? { ...r, beispiel: false } : r);

    // Fehlt der Speicher auf dem Gerät, wird das wie beim ersten Mal behandelt, nie als "alles gelöscht"
    const r = Kueche.rezepte(lokal, da && basis ? basis.rezepte : null, fern.daten, () => Date.now() + Math.random());
    const p = Kueche.plan(planHier || {}, planHier && basis ? basis.plan : null, fernPlan);

    const neu = {};
    if (!da || !Kueche.gleich(r.liste, vorher)) neu[REZEPTE] = { rezepte: r.liste };
    if (!planHier || !Kueche.gleich(p.plan, planHier)) neu[PLAN] = p.plan;
    gemeinsamSchreiben({ [BASIS]: { haushalt, rezepte: fern.daten, rev: fern.rev, plan: fernPlan }, ...neu });
    if (Object.keys(neu).length) melden("kueche-abgeglichen");

    // Hochladen in kleinen Portionen, immer erst die Fotos und dann die Rezepte dazu.
    // Wird die App dabei geschlossen, geht es beim nächsten Mal dort weiter.
    const fotosFern = Kueche.fotosVon(fern.daten), fotosNeu = Kueche.fotosVon(r.stand);
    for (const ids of stueckeln(r.hochladen, 5)) {
      for (const id of ids) {
        const schonDa = (fern.daten[id] && fern.daten[id].fotos) || [];
        for (const foto of r.stand[id].fotos.filter(x => !schonDa.includes(x))) {
          const f = await Fotos.laden(foto).catch(() => null);
          if (f && f.gross) await Anmeldung.speicher(`${FOTOS}/${haushalt}/${encodeURIComponent(foto)}.jpg`, "POST", f.gross);
        }
      }
      await Anmeldung.datenbank("recipes?on_conflict=household_id,id", "POST",
        ids.map(id => ({ household_id: haushalt, id, data: r.stand[id] })));
    }
    for (const ids of stueckeln(r.loeschen, 40)) {
      await Anmeldung.datenbank(`recipes?household_id=eq.${haushalt}&id=in.(${Abgleich.werkzeug.inListe(ids)})`, "DELETE");
    }
    if (p.hochladen.length) {
      await Anmeldung.datenbank("meal_plan?on_conflict=household_id,day", "POST",
        p.hochladen.map(day => ({ household_id: haushalt, day, data: p.stand[day] })));
    }
    const rev = { ...fern.rev };
    [...r.hochladen, ...r.loeschen].forEach(id => delete rev[id]);   // neue Version kommt beim nächsten Abgleich
    gemeinsamSchreiben({ [BASIS]: { haushalt, rezepte: r.stand, rev, plan: p.stand } });

    // Fotos, die zu keinem Rezept mehr gehören, aus dem gemeinsamen Speicher nehmen
    const weg = [...fotosFern].filter(f => !fotosNeu.has(f));
    for (const ids of stueckeln(weg, 100)) {
      await Anmeldung.speicher(FOTOS, "DELETE", { prefixes: ids.map(f => `${haushalt}/${f}.jpg`) }).catch(() => {});
    }
    fotosHolen(haushalt, fotosNeu);   // läuft nebenher weiter
  }

  // Fehlende Fotos nachladen, eins nach dem anderen
  let holt = false;
  const nichtDa = new Set();              // im gemeinsamen Speicher nicht vorhanden: nicht dauernd neu fragen
  async function fotosHolen(haushalt, gebraucht) {
    if (holt || document.hidden) return;
    holt = true;
    let anzahl = 0;
    try {
      const vorhanden = new Set((await Fotos.kennungen()).map(String));
      for (const id of gebraucht) {
        if (vorhanden.has(id) || nichtDa.has(id)) continue;
        if (!Anmeldung.sitzung()) break;
        try {
          const antwort = await Anmeldung.speicher(`authenticated/${FOTOS}/${haushalt}/${encodeURIComponent(id)}.jpg`);
          await Fotos.ausDatei(id, await antwort.blob());
          anzahl++;
        } catch (e) {
          if (e instanceof TypeError) break;   // kein Netz
          nichtDa.add(id);
        }
      }
    } catch (e) {}
    holt = false;
    if (anzahl) melden("fotos-geladen");
  }

  Abgleich.teil(abgleichen);
})();
