import { kopierzeit, weiterText, istOrdner } from './leser.js';

// Startseite und Projektseite. Texte aus dem Lager gelten als fremd und werden nur als Text eingesetzt.
function element(art, text = '', klasse = '') {
  const e = document.createElement(art);
  e.textContent = text;
  if (klasse) e.className = klasse;
  return e;
}

// Öffnet nur die Seite bei GitHub. Gestartet wird dort von Hand, die App selbst startet nichts.
function knopf(adresse) {
  const link = element('a', 'Jetzt kopieren');
  Object.assign(link, { href: adresse, target: '_blank', rel: 'noopener noreferrer', className: 'knopf' });
  return link;
}

const SIGNALE = {
  gelb: 'Wartet auf: dich',
  gruen: 'Wartet auf: KI',
  weiss: 'Wartet auf: niemand (pausiert)',
  unbekannt: 'Wartet auf: nicht erkennbar',
};

const anzahl = ({ ausprobieren, entscheiden }) => `${ausprobieren ?? '?'} ausprobieren, ${entscheiden ?? '?'} entscheiden`;
const namen = projekte => projekte.map(p => p.name).join(', ');

// Nur der Ordner im Lager steht in der Adresse, kein Name und kein Inhalt.
export const anker = ({ ordner }) => `#projekt/${encodeURIComponent(ordner)}`;

function verweis(text, ziel, klasse = '') {
  const link = element('a', text, klasse);
  link.href = ziel;
  return link;
}

// Oben, damit man ohne Scrollen sieht, was wartet. Weiß die App es nicht, sagt sie nicht "nichts" (B-058).
function kasten({ wartend, unklar, nichtKopiert, gestoert }) {
  const abschnitt = element('section', '', 'wartet');
  const sicher = !(unklar.length || nichtKopiert.length || gestoert.length);
  abschnitt.append(element('h2', wartend.length ? 'Wartet auf dich'
    : sicher ? 'Nichts wartet auf dich' : 'Unklar, ob etwas auf dich wartet'));
  if (wartend.length) {
    const liste = element('ul');
    liste.append(...wartend.map(p => {
      const zeile = element('li');
      const link = verweis('', anker(p));
      link.append(element('strong', p.name), element('span', p.naechster, 'schritt'), element('span', anzahl(p.punkte)));
      zeile.append(link);
      return zeile;
    }));
    abschnitt.append(liste);
  }
  if (unklar.length) abschnitt.append(element('p', `Nicht erkennbar bei: ${namen(unklar)}`, 'warnung'));
  if (nichtKopiert.length) abschnitt.append(element('p', `Nicht kopiert bei: ${namen(nichtKopiert)}`, 'warnung'));
  if (gestoert.length) abschnitt.append(element('p', `Kopieren gestört bei: ${namen(gestoert)}`, 'warnung'));
  return abschnitt;
}

// Signal, Warnungen und Datum: auf der Startseite und auf der Projektseite gleich.
function angaben({ text, datum, kopie, gestoertSeit, signal, alter }) {
  const teile = [];
  if (text !== null) teile.push(element('p', SIGNALE[signal], `signal signal-${signal}`));
  if (gestoertSeit !== null) {
    teile.push(element('p', `Kopieren gestört, seit ${gestoertSeit} Tagen kein Lebenszeichen. Der Stand kann veraltet sein.`, 'warnung'));
  }
  if (kopie?.grund) teile.push(element('p', kopie.grund, 'warnung'));
  const angabe = text === null ? 'noch nichts kopiert' : datum ? `Stand vom ${datum}` : 'Datum des Stands fehlt';
  teile.push(element('p', angabe));
  if (alter !== null) teile.push(element('p', `Der Stand ist ${alter} Tage alt.`, 'warnung'));
  if (kopie?.zeit) teile.push(element('p', kopierzeit(kopie.zeit)));
  if (text !== null && kopie === null) teile.push(element('p', 'Die Datei kopie.json fehlt.', 'warnung'));
  return teile;
}

function karte(p) {
  const abschnitt = element('section', '', 'projekt');
  const titel = element('h2');
  titel.append(verweis(p.name, anker(p)));
  abschnitt.append(titel, ...angaben(p));
  if (p.kurz) abschnitt.append(element('p', p.kurz, 'kurz'));
  if (p.punkte.ausprobieren || p.punkte.entscheiden) abschnitt.append(element('p', anzahl(p.punkte)));
  if (p.gruppen.sonst.length) abschnitt.append(element('p', 'Etwas unter "Für den CEO" ist nicht zugeordnet.', 'warnung'));
  if (p.fehlt.length) abschnitt.append(element('p', `In STAND.md fehlt: ${p.fehlt.join(', ')}`, 'warnung'));
  if (p.auftrag) abschnitt.append(knopf(p.auftrag));
  return abschnitt;
}

function block(titel, ...inhalt) {
  const abschnitt = element('div', '', 'block');
  abschnitt.append(element('h3', titel), ...inhalt);
  return abschnitt;
}

const fehlt = was => element('p', `${was} fehlt in STAND.md.`, 'warnung fehlt');

function aufzaehlung(eintraege) {
  const liste = element('ul');
  liste.append(...eintraege.map(eintrag => {
    const zeile = element('li', eintrag.text ?? eintrag);
    if (eintrag.unter?.length) zeile.append(aufzaehlung(eintrag.unter));
    return zeile;
  }));
  return liste;
}

// Absätze und Listen in der Reihenfolge des Stands.
function fliesstext(stuecke) {
  const teile = [];
  let art = 'p';
  for (const stueck of stuecke) {
    if (stueck.art === 'p') teile.push(element('p', stueck.text));
    else {
      if (art !== stueck.art) teile.push(element(stueck.art));
      teile.at(-1).append(element('li', stueck.text));
    }
    art = stueck.art;
  }
  return teile;
}

// null: Die Angabe fehlt. Leer: Es gibt nichts.
const punktliste = (titel, eintraege, was) => block(titel,
  eintraege === null ? fehlt(was) : eintraege.length ? aufzaehlung(eintraege) : element('p', 'nichts'));

function weiterarbeiten({ pfad }) {
  const inhalt = weiterText(pfad);
  const rueckmeldung = element('p');
  rueckmeldung.setAttribute('role', 'status');
  const taste = element('button', 'Weiterarbeiten');
  taste.type = 'button';
  taste.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(inhalt);
      rueckmeldung.textContent = 'In die Zwischenablage kopiert.';
    } catch {
      rueckmeldung.textContent = 'Kopieren ging nicht. Bitte den Text markieren.';
    }
  });
  const abschnitt = block('Zum Weiterarbeiten', element('pre', inhalt), taste, rueckmeldung);
  abschnitt.classList.add('weiter');
  if (!istOrdner(pfad)) {
    abschnitt.append(element('p', 'In projekte.md fehlt für dieses Projekt ein gültiger Ordner auf dem PC.', 'warnung'));
  }
  return abschnitt;
}

export function zeigeProjekt(ziel, p) {
  const abschnitt = element('section', '', 'projekt');
  abschnitt.append(element('h2', p.name), ...angaben(p));
  if (p.auftrag) abschnitt.append(knopf(p.auftrag));
  if (p.text !== null) {
    const ganz = element('details');
    ganz.append(element('summary', 'Ganzen Stand zeigen'), element('pre', p.text));
    abschnitt.append(
      block('Nächster Schritt', ...(p.schritt.length ? fliesstext(p.schritt) : [fehlt('Der Abschnitt "Nächster Schritt"')])),
      weiterarbeiten(p),
      punktliste('Ausprobieren', p.gruppen.ausprobieren, 'Die Zeile "Ausprobieren"'),
      punktliste('Entscheiden', p.gruppen.entscheiden, 'Die Zeile "Entscheiden"'),
      ...(p.gruppen.sonst.length ? [block('Nicht zugeordnet',
        element('p', 'Unter "Für den CEO", aber weder bei Ausprobieren noch bei Entscheiden:', 'warnung'), aufzaehlung(p.gruppen.sonst))] : []),
      punktliste('Offen und Risiken', p.risiken, 'Der Abschnitt "Offen und Risiken"'),
      ganz,
    );
  } else {
    abschnitt.append(element('p', 'Die Datei STAND.md fehlt.', 'warnung'), weiterarbeiten(p));
  }
  ziel.replaceChildren(verweis('Zurück zu den Projekten', '#', 'zurueck'), abschnitt);
}

export function zeigeUebersicht(ziel, daten) {
  const { projekte, hinweis } = daten;
  ziel.replaceChildren(...(projekte.length ? [kasten(daten), ...projekte.map(karte)] : []));
  if (hinweis) ziel.append(element('p', hinweis));
}
