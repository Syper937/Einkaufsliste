// Menge = Zahl + Einheit. Gespeichert wird beides zusammen als Text, z. B. "500 g" –
// so wie es auch die Rezepte machen.
const Menge = (() => {
  const EINHEITEN = ["Stk", "g", "kg", "ml", "Liter", "Packung", "Dose", "Glas", "Flasche", "Becher", "Tüte", "Beutel", "Netz", "Bund", "Kopf", "Kiste", "Tafel", "EL", "TL", "Prise"];
  // andere Schreibweisen, z. B. aus Rezepten
  const AUCH = { l: "Liter", "stück": "Stk", "stk.": "Stk", st: "Stk", "st.": "Stk", gramm: "g", kilo: "kg", pck: "Packung", "pck.": "Packung", "päckchen": "Packung", pkg: "Packung", dosen: "Dose", "gläser": "Glas", flaschen: "Flasche", packungen: "Packung", prisen: "Prise" };

  /** "500 g" → { zahl: "500", einheit: "g" }. Was keine Zahl hat ("etwas"), landet ganz in der Einheit. */
  function zerlegen(text) {
    text = String(text || "").trim();
    const m = text.match(/^([\d½¼¾⅓⅔][\d½¼¾⅓⅔.,\/\s–-]*?)\s*([^\d½¼¾⅓⅔.,\/\s–-].*)?$/);
    const zahl = m ? m[1].trim() : "", rest = m ? m[2] || "" : text;
    const klein = rest.toLowerCase();
    return { zahl, einheit: AUCH[klein] || EINHEITEN.find(e => e.toLowerCase() === klein) || rest };
  }
  const zusammen = (zahl, einheit) => [zahl.trim(), einheit].filter(Boolean).join(" ");

  /** Auswahlfeld füllen. Eine unbekannte Einheit kommt dazu, damit beim Bearbeiten nichts verloren geht. */
  function auswahl(feld, gewaehlt = "") {
    feld.replaceChildren(new Option("Einheit", ""), ...EINHEITEN.map(e => new Option(e, e)));
    if (gewaehlt && !EINHEITEN.includes(gewaehlt)) feld.add(new Option(gewaehlt, gewaehlt));
    feld.value = gewaehlt;
  }

  /** Nur Zahlen zulassen: 2 · 1,5 · 1/2 · 2-3 */
  function nurZahl(feld) {
    feld.addEventListener("input", () => {
      const sauber = feld.value.replace(/[^\d½¼¾⅓⅔.,\/\s–-]/g, "").replace(/^[^\d½¼¾⅓⅔]+/, "");
      if (sauber !== feld.value) feld.value = sauber;
    });
  }
  return { EINHEITEN, zerlegen, zusammen, auswahl, nurZahl };
})();
if (typeof module !== "undefined") module.exports = Menge;   // nur für Tests
