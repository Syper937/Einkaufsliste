// Zeichnet den Gewichtsverlauf als Linie (SVG, ohne Zusatzbibliothek).
// Der Abstand zwischen zwei Punkten entspricht den Tagen dazwischen.
const Diagramm = (() => {
  const HOEHE = 250, OBEN = 28, UNTEN = 44, LINKS = 40, RECHTS = 18;
  const tagNr = datum => Date.parse(datum + "T00:00Z") / 864e5;
  const datumVon = nr => new Date(nr * 864e5).toISOString().slice(0, 10);

  /** Runde Werte für die Gewichtsachse */
  function achse(min, max) {
    const mitte = (min + max) / 2, spanne = Math.max(max - min, 2);
    const u = mitte - spanne / 2, o = mitte + spanne / 2;
    const schritt = [0.5, 1, 2, 5, 10, 20, 50, 100].find(s => Math.ceil(o / s) - Math.floor(u / s) <= 5) || 100;
    const werte = [];
    for (let i = Math.floor(u / schritt); i <= Math.ceil(o / schritt); i++) werte.push(i * schritt);
    return werte;
  }

  /** werte: [{ datum, kg }, …], der älteste zuerst, mindestens einer */
  function zeichnen(behaelter, werte) {
    const breite = Math.max(behaelter.clientWidth, 240);
    const erster = tagNr(werte[0].datum), letzter = tagNr(werte.at(-1).datum), tage = letzter - erster;
    const y = achse(Math.min(...werte.map(w => w.kg)), Math.max(...werte.map(w => w.kg)));
    const yMin = y[0], yMax = y.at(-1), rechts = breite - RECHTS, unten = HOEHE - UNTEN;
    const xVon = nr => tage ? LINKS + 8 + (nr - erster) / tage * (rechts - LINKS - 8) : (LINKS + rechts) / 2;
    const yVon = kg => unten - (kg - yMin) / (yMax - yMin) * (unten - OBEN);
    const punkte = werte.map(w => ({ ...w, x: xVon(tagNr(w.datum)), y: yVon(w.kg) }));

    const linien = y.map(kg => `<line class="gitter" x1="${LINKS}" x2="${rechts}" y1="${yVon(kg)}" y2="${yVon(kg)}"/>
      <text class="achse" x="${LINKS - 8}" y="${yVon(kg) + 4}" text-anchor="end">${kg.toLocaleString("de-DE")}</text>`).join("");

    // Höchstens vier Daten unter der Achse, bei langen Zeiträumen mit Jahr statt Tag
    const anzahl = Math.min(tage, breite < 420 ? 2 : 3);
    const form = tage > 300 ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" };
    const daten = [...new Set(Array.from({ length: anzahl + 1 }, (_, i) => Math.round(erster + (anzahl ? i / anzahl : 0) * tage)))];
    const beschriftung = daten.map((nr, i) => `<text class="achse" x="${tage && i === daten.length - 1 ? rechts + 10 : xVon(nr)}" y="${HOEHE - 8}"
      text-anchor="${!tage ? "middle" : i === 0 ? "start" : i === daten.length - 1 ? "end" : "middle"}">${Gewicht.datumText(datumVon(nr), form)}</text>`).join("");

    const ende = punkte.at(-1);
    const faellt = punkte.length > 1 && punkte.at(-2).y < ende.y;   // dann steht der Wert unter der Linie
    const sichtbar = punkte.length <= 40 ? punkte : [ende];   // viele Werte: nur noch die Linie
    behaelter.innerHTML = `<svg width="${breite}" height="${HOEHE}" viewBox="0 0 ${breite} ${HOEHE}" role="img">
      ${linien}${beschriftung}
      <polyline class="verlauf" points="${punkte.map(p => `${p.x},${p.y}`).join(" ")}"/>
      ${sichtbar.map(p => `<circle class="punkt" cx="${p.x}" cy="${p.y}" r="4.5"/>`).join("")}
      <text class="wert" x="${tage ? rechts + 10 : ende.x}" y="${ende.y + (faellt ? 20 : -12)}" text-anchor="${tage ? "end" : "middle"}">${Gewicht.kgText(ende.kg)}</text>
      <g class="zeiger" visibility="hidden"><line y1="${OBEN - 8}" y2="${unten}"/><circle class="punkt" r="6"/></g>
    </svg><div class="tipp" hidden><b></b><span></span></div>`;
    behaelter.firstChild.setAttribute("aria-label", `Gewichtsverlauf vom ${Gewicht.datumText(werte[0].datum)} bis ${Gewicht.datumText(werte.at(-1).datum)}, zuletzt ${Gewicht.kgText(ende.kg)} Kilogramm. Alle Werte stehen in der Liste darunter.`);

    // Antippen oder darüberfahren zeigt den nächstgelegenen Wert
    const svg = behaelter.firstChild, zeiger = svg.querySelector(".zeiger"), tipp = behaelter.querySelector(".tipp");
    const endwert = svg.querySelector(".wert");
    function zeigen(ev) {
      const x = ev.clientX - svg.getBoundingClientRect().left;
      const p = punkte.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a);
      zeiger.querySelector("line").setAttribute("x1", p.x);
      zeiger.querySelector("line").setAttribute("x2", p.x);
      zeiger.querySelector("circle").setAttribute("cx", p.x);
      zeiger.querySelector("circle").setAttribute("cy", p.y);
      zeiger.setAttribute("visibility", "visible");
      endwert.setAttribute("visibility", "hidden");
      tipp.querySelector("b").textContent = `${Gewicht.kgText(p.kg)} kg`;
      tipp.querySelector("span").textContent = Gewicht.datumText(p.datum, { day: "numeric", month: "short", year: "numeric" });
      tipp.hidden = false;
      tipp.style.left = `${Math.min(Math.max(p.x - tipp.offsetWidth / 2, 0), breite - tipp.offsetWidth)}px`;
      tipp.style.top = `${p.y - tipp.offsetHeight - 14 < 0 ? p.y + 14 : p.y - tipp.offsetHeight - 14}px`;
    }
    function weg() { zeiger.setAttribute("visibility", "hidden"); endwert.removeAttribute("visibility"); tipp.hidden = true; }
    svg.addEventListener("pointerdown", zeigen);
    svg.addEventListener("pointermove", zeigen);
    svg.addEventListener("pointerleave", ev => { if (ev.pointerType === "mouse") weg(); });
  }

  return { zeichnen, achse };
})();
