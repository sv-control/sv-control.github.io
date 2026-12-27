import { holeDateien, fehlertext, liesSchluessel, merkeSchluessel, entferneSchluessel } from './zugang.js';
import { uebersicht } from './leser.js';
import { zeigeUebersicht, zeigeProjekt, zeigeBacklog, zeigePakete, zeigePaket, anker, backlogAnker, paketeAnker, paketAnker } from './ansicht.js';

const finde = id => document.getElementById(id);
const eingabe = finde('eingabe');
const feld = finde('schluessel');
const meldung = finde('meldung');
const stand = finde('stand');
const erneut = finde('erneut');
const entfernen = finde('entfernen');
const beispiel = finde('beispiel');

let schluessel = liesSchluessel();
let daten = null; // zuletzt geladen, nur im Arbeitsspeicher
let lauf = 0; // entwertet Antworten, die nach "Entfernen" oder einem neuen Versuch eintreffen

function zeige({ mitEingabe = false, text = '', mitErneut = false, mitEntfernen = false }) {
  daten = null;
  stand.replaceChildren();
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

  const { dateien, fehler } = await holeDateien(schluessel);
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
  daten = uebersicht(dateien);
  beispiel.hidden = !daten.beispiel;
  zeichne();
}

// Die Adresse entscheidet, was zu sehen ist. So führt auch "Zurück" im Browser zur Startseite.
function zeichne() {
  if (!daten) return;
  const gewaehlt = daten.projekte.find(p => anker(p) === location.hash);
  const mitBacklog = daten.projekte.find(p => backlogAnker(p) === location.hash);
  const mitPaketen = daten.projekte.find(p => paketeAnker(p) === location.hash);
  const [mitPaket, paket] = daten.projekte.flatMap(p => p.pakete.map(x => [p, x]))
    .find(([p, x]) => paketAnker(p, x) === location.hash) ?? [];
  if (gewaehlt) zeigeProjekt(stand, gewaehlt);
  else if (mitBacklog) zeigeBacklog(stand, mitBacklog);
  else if (mitPaketen) zeigePakete(stand, mitPaketen);
  else if (paket) zeigePaket(stand, mitPaket, paket);
  else zeigeUebersicht(stand, daten);
  window.scrollTo(0, 0);
}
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
