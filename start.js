import { holeDateien, fehlertext, liesSchluessel, merkeSchluessel, entferneSchluessel } from './zugang.js';
import { uebersicht } from './leser.js';
import { leseFabrik } from './fabrik.js';
import { findeSprint, sprintZiele } from './sprint.js';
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
// Wo eine Seite beim Wechsel steht, bestimmt die App, nicht der Browser. Sonst stimmt "Zurück" nicht immer.
history.scrollRestoration = 'manual';

let schluessel = liesSchluessel();
let daten = null; // zuletzt geladen, nur im Arbeitsspeicher
let lauf = 0; // entwertet Antworten, die nach "Entfernen" oder einem neuen Versuch eintreffen

// Aufgeklapptes und Lesestelle (Paket 048). Nur im Arbeitsspeicher und außerhalb der gezeichneten Seite:
// Beim Drehen und beim Seitenwechsel wird neu gezeichnet. Nichts davon kommt auf das Gerät.
const offen = new Map(); // Seite und Stelle des Aufklappbaren -> offen oder zu
const verlassen = new Map(); // Seite -> Lesestelle beim Verlassen
let stelle = null; // Lesestelle auf dem, was gerade gezeichnet ist
let breiteDerStelle = 0; // Fensterbreite, bei der sie gilt

const aufklappbare = () => [stand, seite].flatMap(bereich =>
  [...bereich.querySelectorAll('details')].map((d, i) => [`${bereich.dataset.seite} ${i}`, d]));

// Nur was eigenen Text hat und zu sehen ist, taugt als Anhaltspunkt. Die Auswahlleiste klebt und wandert mit.
function anhaltspunkt(e) {
  if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return null;
  const zu = e.closest('details:not([open])');
  if ((zu && e.closest('summary')?.parentElement !== zu) || e.closest('.auswahl')) return null;
  const r = e.getBoundingClientRect();
  return r.height ? r : null;
}

// Was gerade oben im Fenster steht, das Beste zuerst, erst von der Seite, dann von der Liste.
function liesStelle() {
  if (!window.scrollY) return null;
  const punkte = [seite, stand].flatMap(bereich => {
    const hier = [...bereich.querySelectorAll('*')].flatMap((e, nr) => {
      const r = anhaltspunkt(e);
      return r && r.bottom > 0 && r.top < window.innerHeight ? [{ bereich, nr, top: r.top, hoehe: r.height }] : [];
    });
    const beginnen = hier.filter(x => x.top >= 0).sort((a, b) => a.top - b.top);
    const angeschnitten = hier.filter(x => x.top < 0).sort((a, b) => a.hoehe - b.hoehe);
    // Beginnt erst weit unten etwas, liest man gerade mitten in einem langen Stück.
    return beginnen[0]?.top <= window.innerHeight / 3 ? [...beginnen, ...angeschnitten] : [...angeschnitten, ...beginnen];
  });
  const inSeite = seite.getBoundingClientRect().bottom > stand.getBoundingClientRect().bottom;
  return { punkte, inSeite };
}

function springeZu({ punkte }) {
  for (const { bereich, nr, top, hoehe } of punkte) {
    const e = bereich.querySelectorAll('*')[nr];
    const r = e && anhaltspunkt(e);
    if (!r) continue;
    // Ein angeschnittenes Stück bricht anders um: Dann zählt der gelesene Anteil.
    window.scrollBy(0, r.top - (top < 0 ? top / hoehe * r.height : top));
    return;
  }
}

// Laufend merken: Wechselt die Breite, ist schon neu umbrochen, bevor die App davon erfährt.
// Deshalb zählt Rollen nur bei bekannter Breite. Eine neue Breite gilt erst ein Bild später, nach dem Neuzeichnen.
function merkeStelle() {
  if (daten && window.innerWidth === breiteDerStelle) stelle = liesStelle();
}
window.addEventListener('scroll', merkeStelle, { passive: true });
// Liegen beide Breiten auf derselben Seite der 900 Punkt (großes Tablet, Handy), wird nicht neu gezeichnet,
// aber neu umbrochen: Dann springt die App hier an die Stelle. Hineingezoomt bleibt sie, wo sie ist.
window.addEventListener('resize', () => requestAnimationFrame(() => {
  const gezoomt = window.visualViewport?.scale > 1.01;
  if (daten && stelle && !gezoomt && window.innerWidth !== breiteDerStelle) springeZu(stelle);
  breiteDerStelle = window.innerWidth;
  merkeStelle();
}));
document.addEventListener('toggle', merkeStelle, true);

function zeige({ mitEingabe = false, text = '', mitErneut = false, mitEntfernen = false }) {
  daten = null;
  offen.clear();
  verlassen.clear();
  stelle = null;
  delete seite.dataset.seite;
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
    leereAdresse();
    return zeige({ mitEingabe: true, text: fehlertext(fehler) });
  }
  // Bei Störungen bleibt der Schlüssel, damit man ihn nicht neu eintippen muss.
  merkeSchluessel(schluessel);
  if (fehler) return zeige({ text: fehlertext(fehler), mitErneut: true, mitEntfernen: true });
  zeige({ mitEntfernen: true });
  daten = uebersicht(dateien, new Date(), gescheitert, meldungenUnlesbar);
  daten.fabrik = leseFabrik(dateien);
  for (const p of daten.projekte) {
    p.sprint = findeSprint(dateien, p.ordner);
    p.ziele = sprintZiele(dateien, p.ordner, p.text);
  }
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
function zeichne(ziel) {
  if (!daten) return;
  for (const [schluessel, d] of aufklappbare()) offen.set(schluessel, d.open);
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
  stand.dataset.seite = 'liste';
  seite.dataset.seite = fabrik ? FABRIK_ANKER : projekt ? (gewaehlt ? location.hash : anker(projekt)) : '';
  for (const [schluessel, d] of aufklappbare()) d.open = offen.get(schluessel) ?? d.open;
  window.scrollTo(0, 0);
  if (ziel) springeZu(ziel);
  breiteDerStelle = window.innerWidth;
  stelle = liesStelle();
}

breit.addEventListener('change', () => {
  // Wer ohne Auswahl rechts beim ersten Projekt liest, bleibt auch schmal bei ihm.
  const erstes = daten?.oben[0] ?? daten?.weitere[0];
  if (!breit.matches && !location.hash && stelle?.inSeite && erstes) history.replaceState(null, '', anker(erstes));
  zeichne(stelle);
});

window.addEventListener('hashchange', () => {
  const vorher = seite.dataset.seite;
  const neu = location.hash;
  if (vorher) verlassen.set(vorher, stelle);
  // Aus einem Paket zurück steht die Pakete-Seite wieder an derselben Stelle. Sonst beginnt jede Seite oben.
  const zurueck = neu.endsWith('/pakete') && vorher?.startsWith(neu.replace(/pakete$/, 'paket/'));
  zeichne(zurueck ? verlassen.get(neu) : null);
});

eingabe.addEventListener('submit', ereignis => {
  ereignis.preventDefault();
  schluessel = feld.value.trim();
  feld.value = '';
  lade();
});
erneut.addEventListener('click', lade);
// Die Adresse nennt den Ordner des Projekts. Ohne Schlüssel bleibt er dort nicht stehen (B-062, B-138).
function leereAdresse() {
  history.replaceState(null, '', location.pathname + location.search);
}
entfernen.addEventListener('click', () => {
  schluessel = '';
  entferneSchluessel();
  leereAdresse();
  lade();
});
// Wurde der Schlüssel in einem anderen Tab entfernt, verschwinden die Stände auch hier.
window.addEventListener('storage', () => {
  if (schluessel && !liesSchluessel()) {
    schluessel = '';
    leereAdresse();
    lade();
  }
});

lade();
