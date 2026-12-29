// Hält die Einkaufsliste auf diesem Gerät und die gemeinsame Liste in der Datenbank gleich.
// Braucht anmeldung.js und zusammenfuehren.js. Ohne Anmeldung passiert hier nichts.
const Abgleich = (() => {
  const LISTE = "einkaufsliste";
  const BASIS = "einkaufsliste-basis";    // Stand beim letzten Abgleich
  const ALLE = 5000;                      // solange die App offen ist: alle 5 Sekunden nachsehen
  const SEITE = 1000;                     // so viele Zeilen gibt Supabase höchstens auf einmal heraus

  let status = { art: "bereit" };         // bereit | ok | offline | fehler | kein-haushalt
  let laeuft = false, nochmal = false, wecker;
  let beschaeftigt = () => false;         // die Seite meldet hier, wenn gerade gezogen wird

  const lesen = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const schreiben = (k, wert) => localStorage.setItem(k, JSON.stringify(wert));
  const melden = name => window.dispatchEvent(new Event(name));
  function setzen(neu) { status = neu; melden("abgleich-status"); }

  function listeLesen() {
    const g = lesen(LISTE);
    if (Array.isArray(g)) return { artikel: g, reihenfolge: [] };   // alte Version der Liste
    return g && { artikel: g.artikel || [], reihenfolge: g.reihenfolge || [] };
  }

  async function artikelHolen(haushalt) {
    const artikel = {};
    for (let ab = 0; ; ab += SEITE) {
      const zeilen = await Anmeldung.datenbank(
        `shopping_items?select=id,name,qty,cat,done,pos&household_id=eq.${haushalt}&order=id&limit=${SEITE}&offset=${ab}`);
      zeilen.forEach(({ id, ...a }) => { artikel[id] = a; });
      if (zeilen.length < SEITE) return artikel;
    }
  }

  async function abgleichen() {
    const sitzung = Anmeldung.sitzung();
    if (!sitzung) return setzen({ art: "bereit" });

    const mitglied = await Anmeldung.datenbank(`household_members?select=household_id&user_id=eq.${sitzung.nutzer}`);
    if (!mitglied.length) return setzen({ art: "kein-haushalt" });
    const haushalt = mitglied[0].household_id;

    const [artikel, kategorien] = await Promise.all([
      artikelHolen(haushalt),
      Anmeldung.datenbank(`shopping_categories?select=names&household_id=eq.${haushalt}`),
    ]);
    const fern = { artikel, reihenfolge: kategorien.length ? kategorien[0].names : null };

    // Ab hier bis zum Hochladen ohne Pause, damit keine Eingabe dazwischenkommt
    if (beschaeftigt()) { nochmal = true; return; }
    const jetzt = Anmeldung.sitzung();
    if (!jetzt || jetzt.nutzer !== sitzung.nutzer) return setzen({ art: "bereit" });
    const lokal = listeLesen();
    let basis = lesen(BASIS);
    // Anderer Haushalt oder Liste auf dem Gerät verloren: wie beim ersten Mal, nie als "alles gelöscht" deuten
    if (!lokal || !basis || basis.haushalt !== haushalt) basis = null;

    const vorher = lokal || { artikel: [], reihenfolge: [] };
    const e = Zusammenfuehren(vorher, basis, fern);
    const geaendert = !lokal || JSON.stringify(e.liste) !== JSON.stringify(vorher);
    // Erst die Basis, dann die Liste. Was noch nicht hochgeladen ist, bleibt so als Unterschied erkennbar.
    schreiben(BASIS, { haushalt, ...fern, reihenfolge: fern.reihenfolge || [] });
    if (geaendert) { schreiben(LISTE, e.liste); melden("liste-abgeglichen"); }

    if (e.hochladen.length) {
      await Anmeldung.datenbank("shopping_items?on_conflict=household_id,id", "POST",
        e.hochladen.map(id => ({ household_id: haushalt, id, ...e.stand.artikel[id] })));
    }
    for (let i = 0; i < e.loeschen.length; i += 50) {
      const ids = e.loeschen.slice(i, i + 50).map(id => `"${id.replace(/["\\]/g, "\\$&")}"`).join(",");
      await Anmeldung.datenbank(`shopping_items?household_id=eq.${haushalt}&id=in.(${encodeURIComponent(ids)})`, "DELETE");
    }
    if (e.reihenfolgeNeu) {
      await Anmeldung.datenbank("shopping_categories?on_conflict=household_id", "POST",
        [{ household_id: haushalt, names: e.stand.reihenfolge }]);
    }
    schreiben(BASIS, { haushalt, ...e.stand });
    setzen({ art: "ok", um: Date.now() });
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

  return { starten, jetzt, bald, text, status: () => status };
})();
