// Hält die Einkaufsliste auf diesem Gerät und die gemeinsame Liste in der Datenbank gleich.
// Braucht anmeldung.js und zusammenfuehren.js. Ohne Anmeldung passiert hier nichts.
const Abgleich = (() => {
  const LISTE = "einkaufsliste";
  const BASIS = "einkaufsliste-basis";    // Stand beim letzten Abgleich
  const ALLE = 5000;                      // solange die App offen ist: alle 5 Sekunden nachsehen
  const SEITE = 1000;

  let status = { art: "bereit" };         // bereit | ok | offline | fehler | kein-haushalt
  let laeuft = false, nochmal = false, wecker;
  let beschaeftigt = () => false;         // die Seite meldet hier, wenn gerade gezogen wird

  const lesen = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  // Zusammengehörige Stände schreiben: alles oder nichts. Sonst sähe es bei vollem Speicher so aus,
  // als wäre auf dem Gerät etwas gelöscht worden.
  function gemeinsamSchreiben(werte) {
    const vorher = Object.keys(werte).map(k => [k, localStorage.getItem(k)]);
    try {
      Object.entries(werte).forEach(([k, wert]) => localStorage.setItem(k, JSON.stringify(wert)));
    } catch (e) {
      vorher.forEach(([k]) => localStorage.removeItem(k));
      vorher.forEach(([k, alt]) => { if (alt !== null) localStorage.setItem(k, alt); });
      throw new Error("Der Speicher auf diesem Gerät ist voll.");
    }
  }
  const melden = name => window.dispatchEvent(new Event(name));
  function setzen(neu) { status = neu; melden("abgleich-status"); }

  function listeLesen() {
    const g = lesen(LISTE);
    if (Array.isArray(g)) return { artikel: g, reihenfolge: [] };   // alte Version der Liste
    return g && { artikel: g.artikel || [], reihenfolge: g.reihenfolge || [] };
  }

  // Supabase gibt höchstens 1000 Zeilen auf einmal heraus, deshalb seitenweise holen
  async function alleZeilen(pfad) {
    const alle = [];
    for (;;) {
      const zeilen = await Anmeldung.datenbank(`${pfad}&order=id&limit=${SEITE}&offset=${alle.length}`);
      alle.push(...zeilen);
      if (zeilen.length < SEITE) return alle;
    }
  }
  const inListe = ids => encodeURIComponent(ids.map(id => `"${id.replace(/["\\]/g, "\\$&")}"`).join(","));

  // ---------- Teil 1: Einkaufsliste ----------
  async function listeAbgleichen(haushalt, nochGueltig) {
    const [zeilen, kategorien] = await Promise.all([
      alleZeilen(`shopping_items?select=id,name,qty,cat,done,pos&household_id=eq.${haushalt}`),
      Anmeldung.datenbank(`shopping_categories?select=names&household_id=eq.${haushalt}`),
    ]);
    const artikel = Object.fromEntries(zeilen.map(({ id, ...a }) => [id, a]));
    const fern = { artikel, reihenfolge: kategorien.length ? kategorien[0].names : null };

    // Ab hier bis zum Hochladen ohne Pause, damit keine Eingabe dazwischenkommt
    if (!nochGueltig()) return;
    const lokal = listeLesen();
    let basis = lesen(BASIS);
    // Anderer Haushalt oder Liste auf dem Gerät verloren: wie beim ersten Mal, nie als "alles gelöscht" deuten
    if (!lokal || !basis || basis.haushalt !== haushalt) basis = null;

    const vorher = lokal || { artikel: [], reihenfolge: [] };
    const e = Zusammenfuehren(vorher, basis, fern);
    const geaendert = !lokal || JSON.stringify(e.liste) !== JSON.stringify(vorher);
    // Als Basis gilt der geholte Stand. Was noch nicht hochgeladen ist, bleibt so als Unterschied erkennbar.
    gemeinsamSchreiben({
      [BASIS]: { haushalt, ...fern, reihenfolge: fern.reihenfolge || [] },
      ...(geaendert && { [LISTE]: e.liste }),
    });
    if (geaendert) melden("liste-abgeglichen");

    if (e.hochladen.length) {
      await Anmeldung.datenbank("shopping_items?on_conflict=household_id,id", "POST",
        e.hochladen.map(id => ({ household_id: haushalt, id, ...e.stand.artikel[id] })));
    }
    for (let i = 0; i < e.loeschen.length; i += 50) {
      await Anmeldung.datenbank(`shopping_items?household_id=eq.${haushalt}&id=in.(${inListe(e.loeschen.slice(i, i + 50))})`, "DELETE");
    }
    if (e.reihenfolgeNeu) {
      await Anmeldung.datenbank("shopping_categories?on_conflict=household_id", "POST",
        [{ household_id: haushalt, names: e.stand.reihenfolge }]);
    }
    gemeinsamSchreiben({ [BASIS]: { haushalt, ...e.stand } });
  }

  // Weitere Teile (Rezepte und Essensplan) melden sich mit Abgleich.teil(…) an
  const teile = [listeAbgleichen];

  async function abgleichen() {
    const sitzung = Anmeldung.sitzung();
    if (!sitzung) return setzen({ art: "bereit" });
    const mitglied = await Anmeldung.datenbank(`household_members?select=household_id&user_id=eq.${sitzung.nutzer}`);
    if (!mitglied.length) return setzen({ art: "kein-haushalt" });

    // Darf jetzt etwas ausgetauscht werden? Nicht, wenn gerade gezogen wird oder sich das Konto geändert hat
    const nochGueltig = () => {
      if (beschaeftigt()) { nochmal = true; return false; }
      const s = Anmeldung.sitzung();
      return !!s && s.nutzer === sitzung.nutzer;
    };
    for (const teil of teile) await teil(mitglied[0].household_id, nochGueltig);
    setzen(Anmeldung.sitzung() ? { art: "ok", um: Date.now() } : { art: "bereit" });
  }

  async function jetzt() {
    if (!Anmeldung.sitzung()) { if (status.art !== "bereit") setzen({ art: "bereit" }); return; }
    if (laeuft) { nochmal = true; return; }
    laeuft = true;
    clearTimeout(wecker);
    try {
      // Sind mehrere Seiten der App offen, gleicht immer nur eine ab
      if (navigator.locks) await navigator.locks.request("einkaufsliste-abgleich", abgleichen);
      else await abgleichen();
    } catch (e) {
      // fetch meldet fehlendes Netz als TypeError
      if (!Anmeldung.sitzung()) setzen({ art: "bereit" });
      else setzen(e instanceof TypeError || !navigator.onLine ? { art: "offline" } : { art: "fehler", text: e.message });
    }
    laeuft = false;
    planen(nochmal ? 500 : ALLE);
    nochmal = false;
  }
  function planen(ms) {
    clearTimeout(wecker);
    if (!document.hidden && Anmeldung.sitzung()) wecker = setTimeout(jetzt, ms);
  }

  /** Nach einer Änderung aufrufen: gleicht gleich ab (kurz gebündelt) */
  function bald() { if (laeuft) nochmal = true; else planen(600); }

  function starten(optionen = {}) {
    if (optionen.beschaeftigt) beschaeftigt = optionen.beschaeftigt;
    window.addEventListener("online", jetzt);
    window.addEventListener("pageshow", e => { if (e.persisted) jetzt(); });
    document.addEventListener("visibilitychange", jetzt);   // beim Weglegen noch schnell senden, beim Zurückkommen holen
    jetzt();
  }

  function text() {
    if (!Anmeldung.sitzung()) return "";
    if (status.art === "ok") return "geteilt";
    if (status.art === "offline") return "offline";
    if (status.art === "kein-haushalt") return "nicht geteilt";
    if (status.art === "fehler") return "Fehler, siehe Konto";
    return "";
  }

  return {
    starten, jetzt, bald, text, status: () => status,
    teil: f => teile.push(f),
    werkzeug: { lesen, gemeinsamSchreiben, alleZeilen, inListe, melden },
  };
})();
