import { holeDateien, fehlertext, liesSchluessel, merkeSchluessel, entferneSchluessel } from './zugang.js';
import { uebersicht } from './leser.js';
import { leseFabrik } from './fabrik.js';
import { findeSprint } from './sprint.js';
import { zeigeUebersicht, zeigeProjekt, zeigeBacklog, zeigePakete, zeigePaket, zeigeFabrik, zeigeSprint, FABRIK_ANKER, anker, backlogAnker, sprintAnker, paketeAnker, paketAnker } from './ansicht.js';

const finde = id => document.getElementById(id);
const eingabe = finde('eingabe');
const feld = finde('schluessel');
const meldung = finde('meldung');
const stand = finde('stand');
const erneut = finde('erneut');
const entfernen = finde('entfernen');
const beispiel = finde('beispiel');
const kopiert = finde('kopiert');
const seite = finde('seite');
const wechsel = finde('wechsel');
const haupt = document.querySelector('main');
// Ab dieser Breite stehen Liste und Projekt nebeneinander (wie in app.css).
const breit = matchMedia('(min-width: 900px)');

let schluessel = liesSchluessel();
let daten = null; // zuletzt geladen, nur im Arbeitsspeicher
let lauf = 0; // entwertet Antworten, die nach "Entfernen" oder einem neuen Versuch eintreffen

function zeige({ mitEingabe = false, text = '', mitErneut = false, mitEntfernen = false }) {
  daten = null;
  stand.replaceChildren();
  seite.replaceChildren();
  haupt.classList.remove('daten', 'detail', 'fabrik');
  wechsel.hidden = true;
  kopiert.hidden = true;
  beispiel.hidden = true; // erst die geladenen Daten sagen, ob sie erfunden sind
  eingabe.hidden = !mitEingabe;
  meldung.textContent = text;
  meldung.hidden = !text;
  erneut.hidden = !mitErneut;
  entfernen.hidden = !mitEntfernen;
}

async function lade() {
  const meiner = ++lauf;
  if (!schluessel) return zeige({ mitEingabe: true });
  zeige({ mitEntfernen: true });
  stand.textContent = 'Lädt …';

  const { dateien, gescheitert, meldungenUnlesbar, fehler } = await holeDateien(schluessel);
  if (meiner !== lauf) return;

  if (fehler === 'falscher-schluessel') {
    schluessel = '';
    entferneSchluessel();
    return zeige({ mitEingabe: true, text: fehlertext(fehler) });
  }
  // Bei Störungen bleibt der Schlüssel, damit man ihn nicht neu eintippen muss.
  merkeSchluessel(schluessel);
  if (fehler) return zeige({ text: fehlertext(fehler), mitErneut: true, mitEntfernen: true });
  zeige({ mitEntfernen: true });
  daten = uebersicht(dateien, new Date(), gescheitert, meldungenUnlesbar);
  daten.fabrik = leseFabrik(dateien);
  for (const p of daten.projekte) p.sprint = findeSprint(dateien, p.ordner);
  wechsel.hidden = false;
  beispiel.hidden = !daten.beispiel;
  kopiert.textContent = daten.zuletztKopiert;
  kopiert.hidden = !daten.zuletztKopiert;
  haupt.classList.add('daten');
  zeichne();
}

// Die Adresse entscheidet, was zu sehen ist. So führt auch "Zurück" im Browser zur Startseite.
// Gibt null, wenn die Adresse zu keinem Projekt passt, sonst das Projekt und wie seine Seite gezeigt wird.
function ausAdresse() {
  for (const p of daten.projekte) {
    if (anker(p) === location.hash) return [p, () => zeigeProjekt(seite, p)];
    if (backlogAnker(p) === location.hash) return [p, () => zeigeBacklog(seite, p)];
    if (p.sprint && sprintAnker(p) === location.hash) return [p, () => zeigeSprint(seite, p)];
    if (paketeAnker(p) === location.hash) return [p, () => zeigePakete(seite, p)];
    const paket = p.pakete.find(x => paketAnker(p, x) === location.hash);
    if (paket) return [p, () => zeigePaket(seite, p, paket)];
  }
  return null;
}

// Schmal: Liste oder Seite. Breit: beides, ohne Auswahl mit dem ersten Projekt der Liste.
// Die Fabrik steht an der Stelle der Seite. Gebaut wird nur, was zu sehen ist, damit nichts doppelt dasteht.
function zeichne() {
  if (!daten) return;
  const fabrik = location.hash === FABRIK_ANKER;
  const gewaehlt = fabrik ? null : ausAdresse();
  const erstes = breit.matches && !fabrik ? daten.oben[0] ?? daten.weitere[0] : undefined;
  const [projekt, zeigeSeite] = gewaehlt ?? [erstes, erstes && (() => zeigeProjekt(seite, erstes))];
  haupt.classList.toggle('detail', !!gewaehlt);
  haupt.classList.toggle('fabrik', fabrik);
  for (const link of wechsel.querySelectorAll('a')) {
    if ((link.hash === FABRIK_ANKER) === fabrik) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (breit.matches || !(gewaehlt || fabrik)) zeigeUebersicht(stand, daten, breit.matches ? projekt : undefined);
  else stand.replaceChildren();
  if (fabrik) zeigeFabrik(seite, daten);
  else if (zeigeSeite) zeigeSeite();
  else seite.replaceChildren();
  window.scrollTo(0, 0);
}
breit.addEventListener('change', zeichne);
window.addEventListener('hashchange', zeichne);

eingabe.addEventListener('submit', ereignis => {
  ereignis.preventDefault();
  schluessel = feld.value.trim();
  feld.value = '';
  lade();
});
erneut.addEventListener('click', lade);
entfernen.addEventListener('click', () => {
  schluessel = '';
  entferneSchluessel();
  lade();
});
// Wurde der Schlüssel in einem anderen Tab entfernt, verschwinden die Stände auch hier.
window.addEventListener('storage', () => {
  if (schluessel && !liesSchluessel()) {
    schluessel = '';
    lade();
  }
});

lade();
