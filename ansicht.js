import { istPc, ersterSatz, grauZeile, kopfZeile, mehrZeilen, warnungGescheitert, nurTeilweise, ORDNER_WURZEL } from './leser.js';
import { stationen } from './fabrik.js';
import { KI_ORDNER, HINWEIS, IDEE_TEXT, AENDERN_TEXT, weiterLink, ideeLink, kopierText } from './ki.js';

// Startseite und Projektseite. Texte aus dem Lager gelten als fremd und werden nur als Text eingesetzt.
function element(art, text = '', klasse = '') {
  const e = document.createElement(art);
  e.textContent = text;
  if (klasse) e.className = klasse;
  return e;
}

const SIGNALE = {
  gelb: 'Wartet auf: dich',
  gruen: 'Wartet auf: KI',
  weiss: 'Wartet auf: niemand (pausiert)',
  unbekannt: 'Wartet auf: nicht erkennbar',
};


// Nur der Ordner im Lager steht in der Adresse, kein Name und kein Inhalt.
export const anker = ({ ordner }) => `#projekt/${encodeURIComponent(ordner)}`;

function verweis(text, ziel, klasse = '') {
  const link = element('a', text, klasse);
  link.href = ziel;
  return link;
}

// Ein Knopf, der in einem neuen Tab öffnet. Angezeigte und geöffnete Adresse kommen aus demselben Wert.
function nachAussen(text, adresse) {
  const link = verweis(text, adresse, 'knopf');
  Object.assign(link, { target: '_blank', rel: 'noopener noreferrer' });
  return link;
}

// Knopf und daneben (am Handy darunter), was er öffnet (Entscheidung 010).
function aktion(klasse, knopf, ...ziel) {
  const abschnitt = element('div', '', `aktion ${klasse}`);
  const angaben = element('div', '', 'ziel');
  angaben.append(...ziel);
  abschnitt.append(knopf, angaben);
  return abschnitt;
}

function hinweis(klasse, text, stil = 'warnung') {
  const abschnitt = element('div', '', `aktion ${klasse}`);
  abschnitt.append(element('p', text, stil));
  return abschnitt;
}

// Erst der Servername, darunter die ganze Adresse.
function zielAngabe({ server, adresse }) {
  const ziel = element('p');
  ziel.append(element('code', adresse, 'adresse'));
  return [element('p', server, 'server'), ziel];
}

// Öffnet nur die Seite bei GitHub. Gestartet wird dort von Hand, die App selbst startet nichts.
function jetztKopieren({ auftrag }) {
  if (!auftrag) return [];
  if (!auftrag.gueltig) {
    return [element('p', 'Kein Knopf "Jetzt kopieren": In projekte.md braucht dieses Projekt bei "Repo bei GitHub" '
      + 'eine Angabe in der Form "Konto/Repo".', 'warnung')];
  }
  return [aktion('auftrag', nachAussen('Jetzt kopieren', auftrag.adresse), ...zielAngabe(auftrag))];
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

// Name der KI und Ordner stehen beim Knopf. Anzeige und Link kommen aus demselben Wert.
function weiterarbeiten({ pfad }) {
  const amPc = istPc(navigator.userAgent);
  const adresse = weiterLink(pfad, amPc);
  if (!adresse) {
    return hinweis('weiter', `Kein Knopf: In projekte.md steht für dieses Projekt kein gültiger Ordner direkt unter ${ORDNER_WURZEL}.`);
  }
  const ordner = element('p');
  ordner.append(element('code', pfad));
  const ziel = [element('p', KI_ORDNER), ordner];
  if (!amPc) {
    const kurz = element('p', `${HINWEIS.handy} `);
    kurz.append(element('code', pfad.slice(ORDNER_WURZEL.length + 1)));
    ziel.push(kurz);
  }
  // Ohne neuen Tab: Die App übernimmt die Adresse, die Seite bleibt stehen.
  return aktion('weiter', verweis('Weiterarbeiten', adresse, 'knopf haupt'), ...ziel);
}

// Der Text steht lesbar da, darunter die Taste zum Kopieren und ihre Rückmeldung.
function zumKopieren(inhalt) {
  const rueckmeldung = element('p');
  rueckmeldung.setAttribute('role', 'status');
  const taste = element('button', 'Text kopieren');
  taste.type = 'button';
  taste.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(inhalt);
      rueckmeldung.textContent = 'In die Zwischenablage kopiert.';
    } catch {
      rueckmeldung.textContent = 'Kopieren ging nicht. Bitte den Text markieren.';
    }
  });
  return [element('pre', inhalt), taste, rueckmeldung];
}

function oeffnen({ programm }) {
  if (!programm) return [];
  const { gueltig, router, adresse, server, lokal, nurPc } = programm;
  if (router) {
    return [hinweis('programm', 'Kein Knopf: Die Adresse in projekte.md führt zu deinem Router (fritz.box). '
      + 'Solche Adressen öffnet die App nicht.')];
  }
  if (!gueltig) {
    return [hinweis('programm', 'Kein Knopf: In projekte.md braucht dieses Projekt eine Adresse mit https oder http://localhost '
      + 'und bei "Erreichbar" den Wert "überall" oder "nur am PC".')];
  }
  if (nurPc && !istPc(navigator.userAgent)) return [hinweis('programm', 'Öffnen geht nur am PC.', 'grau')];
  return [aktion('programm', nachAussen('Öffnen', adresse), ...zielAngabe({ server, adresse }),
    ...(lokal ? [element('p', 'Das Programm muss am PC laufen.')] : []))];
}

export const backlogAnker = p => `${anker(p)}/backlog`;

const OHNE_BACKLOG = 'Für dieses Projekt fehlt das Backlog (backlog.md).';

export const paketeAnker = p => `${anker(p)}/pakete`;
// Nur die Nummer steht in der Adresse. Haben zwei Dateien dieselbe, zählt die Stelle dahinter.
export function paketAnker(p, paket) {
  const gleiche = p.pakete.filter(x => x.nr === paket.nr);
  return `${anker(p)}/paket/${paket.nr}${gleiche.length > 1 ? `-${gleiche.indexOf(paket) + 1}` : ''}`;
}

// Eine Nummer steht nie allein.
const paketName = ({ nr, titel }) => `Paket ${nr}: ${titel || 'Titel fehlt'}`;
const OHNE_PAKETE = 'Für dieses Projekt sind keine Pakete (plan/NNN-titel.md) kopiert.';

export function zeigePakete(ziel, p) {
  const abschnitt = element('section', '', 'projekt');
  abschnitt.append(element('h2', `${p.name}: Pakete`));
  // Wurde beim Kopieren etwas zurückgehalten, fehlt hier vielleicht ein Paket oder es ist alt.
  if (p.kopie?.grund) abschnitt.append(element('p', p.kopie.grund, 'warnung'));
  if (!p.pakete.length) abschnitt.append(element('p', OHNE_PAKETE, 'warnung'));
  else {
    const liste = element('ul', '', 'pakete');
    liste.append(...p.pakete.map(paket => {
      const zeile = element('li');
      const link = verweis('', paketAnker(p, paket));
      link.append(element('strong', paketName(paket)), element('span', `Stand: ${paket.stand || 'fehlt'}`),
        element('span', paket.nutzen || 'Nutzen fehlt'));
      zeile.append(link);
      if (paket.fehlt.length) zeile.append(element('p', `Im Paket fehlt: ${paket.fehlt.join(', ')}`, 'warnung'));
      return zeile;
    }));
    abschnitt.append(liste);
  }
  ziel.replaceChildren(verweis('Zurück zum Projekt', anker(p), 'zurueck'), abschnitt);
}

// Erfüllt oder offen steht als Wort da, nicht nur als Zeichen.
function pruefliste(eintraege) {
  const liste = element('ul', '', 'kriterien');
  liste.append(...eintraege.map(({ offen, text }) => {
    const zeile = element('li');
    if (offen !== null) zeile.append(element('strong', offen ? 'noch offen' : 'erfüllt', offen ? 'offen' : 'erfuellt'), ' ');
    zeile.append(text);
    return zeile;
  }));
  return liste;
}

function ausDemBacklog(p, { herkunft, herkunftText, fehlt }) {
  if (fehlt.includes('Backlog')) return [element('p', 'Im Paket fehlt die Angabe zum Backlog.', 'warnung')];
  const titel = nr => p.backlog?.titel.get(nr)
    ?? (p.backlog ? '(im Backlog nicht gefunden)' : '(Titel unbekannt, das Backlog fehlt)');
  const teile = herkunft.length
    ? [aufzaehlung(herkunft.map(({ nr, zusatz }) => `${nr} · ${titel(nr)}${zusatz ? ` (${zusatz})` : ''}`))] : [];
  if (herkunftText) teile.push(element('p', `Im Paket steht: ${herkunftText}`));
  return teile.length ? teile : [element('p', 'Aus keinem Backlog-Eintrag.')];
}

export function zeigePaket(ziel, p, paket) {
  const abschnitt = element('section', '', 'projekt paket');
  abschnitt.append(element('p', p.name), element('h2', paketName(paket)), element('p', `Stand: ${paket.stand || 'fehlt'}`));
  if (p.kopie?.grund) abschnitt.append(element('p', p.kopie.grund, 'warnung'));
  if (paket.fehlt.length) abschnitt.append(element('p', `Im Paket fehlt: ${paket.fehlt.join(', ')}`, 'warnung'));
  const pruefer = paket.runden.map(({ kopf, fazit }) => {
    const runde = element('div', '', 'runde');
    if (kopf) runde.append(element('p', kopf, 'ergebnis'));
    runde.append(element('p', fazit ? `Fazit: ${fazit}` : 'Ohne Fazit.'));
    return runde;
  });
  if (!pruefer.length) pruefer.push(...(paket.pruefText.length ? fliesstext(paket.pruefText) : [element('p', 'noch nichts')]));
  const ganz = element('details');
  ganz.append(element('summary', 'Ganzes Paket zeigen'), element('pre', paket.text));
  abschnitt.append(
    block('Was es bringt', element('p', paket.nutzen || 'Nutzen fehlt'), ...fliesstext(paket.ziel)),
    block('So prüfst du es', paket.kriterien.length ? pruefliste(paket.kriterien) : element('p', 'Keine Kriterien zu finden.', 'warnung'),
      ...(paket.selbst.length ? [element('p', 'Was du selbst tust:'), ...fliesstext(paket.selbst)] : [])),
    block('Was der Prüfer sagt', ...pruefer),
    block('Aus dem Backlog', ...ausDemBacklog(p, paket)),
    ganz,
  );
  ziel.replaceChildren(verweis('Zurück zu den Paketen', paketeAnker(p), 'zurueck'), abschnitt);
}

// Die Beschreibung ist zugeklappt, damit die Liste überschaubar bleibt.
function eintrag({ nr, titel, rest, prio }) {
  const zeile = element('li');
  const kurz = `${nr} · ${titel}`;
  if (!rest && !prio) {
    zeile.textContent = kurz;
    return zeile;
  }
  const mehr = element('details');
  mehr.append(element('summary', kurz), ...(rest ? [element('p', rest)] : []), ...(prio ? [element('p', `Priorität: ${prio}`)] : []));
  zeile.append(mehr);
  return zeile;
}

function gruppe(titel, zeilen, offen = false) {
  const abschnitt = element('details', '', 'gruppe');
  abschnitt.open = offen;
  const kopf = element('summary');
  kopf.append(element('h3', `${titel} (${zeilen.length})`));
  const liste = element('ul');
  liste.append(...zeilen);
  abschnitt.append(kopf, zeilen.length ? liste : element('p', 'nichts'));
  return abschnitt;
}

export function zeigeBacklog(ziel, p) {
  const abschnitt = element('section', '', 'projekt backlog');
  abschnitt.append(element('h2', `${p.name}: Backlog`));
  // Wurde beim Kopieren etwas zurückgehalten, kann das Backlog hier alt sein.
  if (p.kopie?.grund) abschnitt.append(element('p', p.kopie.grund, 'warnung'));
  const b = p.backlog;
  if (!b) abschnitt.append(element('p', OHNE_BACKLOG, 'warnung'));
  else {
    if (b.ohneTabelle) abschnitt.append(element('p', 'In backlog.md ist keine Tabelle in der Form des Leitstands zu finden.', 'warnung'));
    abschnitt.append(
      element('p', `${b.anzahl} Einträge in der Datei`),
      gruppe('Zu entscheiden', b.entscheiden.map(eintrag), true),
      ...(b.sonst.length ? [gruppe('Nicht zugeordnet', b.sonst.map(text => element('li', text)), true)] : []),
      gruppe('Später', b.spaeter.map(eintrag)),
      gruppe('Schon Paket', b.paket.map(eintrag)),
      gruppe('Verworfen', b.verworfen.map(eintrag)),
    );
  }
  ziel.replaceChildren(verweis('Zurück zum Projekt', anker(p), 'zurueck'), abschnitt);
}

// Liste mit Anzahl. Ab dem fünften Punkt ist der Rest zugeklappt. null: Die Angabe fehlt. Leer: Es gibt nichts.
const SICHTBAR = 4;
function punktgruppe(titel, eintraege, was, ...davor) {
  const karte = element('div', '', 'kasten');
  if (!eintraege?.length) karte.append(eintraege ? element('p', 'nichts', 'leer') : fehlt(was));
  else {
    karte.append(aufzaehlung(eintraege.slice(0, SICHTBAR)));
    const rest = eintraege.slice(SICHTBAR);
    if (rest.length) {
      const mehr = element('details', '', 'weitere-punkte');
      mehr.append(element('summary', `${rest.length} weitere anzeigen`), aufzaehlung(rest));
      karte.append(mehr);
    }
  }
  const abschnitt = block(`${titel} (${eintraege?.length ?? '?'})`, ...davor, karte);
  abschnitt.classList.add('liste');
  return abschnitt;
}

function zugeklappt(titel, klasse, ...inhalt) {
  const details = element('details', '', klasse);
  details.append(element('summary', titel), ...inhalt);
  return details;
}

const technik = p => [...jetztKopieren(p), zugeklappt('Text zum Kopieren', 'zum-kopieren', ...zumKopieren(kopierText(p.pfad))),
  ...(p.text === null ? [] : [zugeklappt('Ganzen Stand zeigen', 'ganz', element('pre', p.text))])];

function risikoliste({ text, risiken }) {
  if (text === null) return [element('p', 'Die Datei STAND.md fehlt.', 'warnung')];
  if (!risiken) return [fehlt('Der Abschnitt "Offen und Risiken"')];
  return [risiken.length ? aufzaehlung(risiken) : element('p', 'nichts')];
}

// Jede Zeile ist als Ganzes anklickbar: Pakete und Backlog führen auf eigene Seiten, der Rest klappt hier auf.
function mehrZumProjekt(p) {
  const liste = element('ul', '', 'kasten');
  liste.append(...mehrZeilen(p).map(({ art, titel, grau, warnung }) => {
    const ziel = { pakete: paketeAnker, backlog: backlogAnker }[art];
    const reihe = ziel ? verweis('', ziel(p), 'reihe') : element('summary', '', 'reihe');
    const inhalt = element('span', '', 'inhalt');
    inhalt.append(element('span', titel, 'name'), element('span', grau, warnung ? 'grau warnung' : 'grau'));
    const pfeil = element('span', '›', 'pfeil');
    pfeil.setAttribute('aria-hidden', 'true');
    reihe.append(inhalt, pfeil);
    const punkt = element('li', '', `mehr-${art}`);
    if (ziel) punkt.append(reihe);
    else {
      const aufklappen = element('details');
      const darin = element('div', '', 'reihe-inhalt');
      darin.append(...(art === 'technik' ? technik(p) : risikoliste(p)));
      aufklappen.append(reihe, darin);
      punkt.append(aufklappen);
    }
    return punkt;
  }));
  const abschnitt = block('Mehr zum Projekt', liste);
  abschnitt.classList.add('liste', 'mehr');
  return abschnitt;
}

function kopf(p) {
  const licht = ampel(p.signal);
  licht.classList.add('gross');
  // Derselbe Satz steht daneben als Text.
  licht.setAttribute('aria-hidden', 'true');
  const angaben = element('div');
  angaben.append(element('h2', p.name), element('p', SIGNALE[p.signal], 'dran'), element('p', kopfZeile(p), 'grau'));
  const abschnitt = element('div', '', 'kopf');
  abschnitt.append(licht, angaben);
  return abschnitt;
}

function naechsterSchritt(p) {
  const inhalt = p.text === null ? [element('p', 'Ohne STAND.md nicht bekannt.')]
    : p.schritt.length ? fliesstext(p.schritt) : [fehlt('Der Abschnitt "Nächster Schritt"')];
  const abschnitt = block('Nächster Schritt', ...inhalt, weiterarbeiten(p), ...oeffnen(p));
  abschnitt.classList.add('schritt');
  return abschnitt;
}

export function zeigeProjekt(ziel, p) {
  const abschnitt = element('section', '', 'projekt projektseite');
  // Warnungen stehen oben, ohne etwas aufzuklappen.
  abschnitt.append(kopf(p), ...warnTexte(p).map(text => element('p', text, 'warnung')), naechsterSchritt(p));
  const rechts = element('div');
  const spalten = element('div', '', 'spalten');
  if (p.text !== null) {
    const links = element('div');
    links.append(punktgruppe('Ausprobieren', p.gruppen.ausprobieren, 'Die Zeile "Ausprobieren"'));
    rechts.append(punktgruppe('Entscheiden', p.gruppen.entscheiden, 'Die Zeile "Entscheiden"'),
      ...(p.gruppen.sonst.length ? [punktgruppe('Nicht zugeordnet', p.gruppen.sonst, '',
        element('p', 'Unter "Für den CEO", aber weder bei Ausprobieren noch bei Entscheiden:', 'warnung'))] : []));
    spalten.append(links);
  }
  rechts.append(mehrZumProjekt(p));
  spalten.append(rechts);
  abschnitt.append(spalten);
  const zurueck = verweis('', '#', 'zurueck projekte');
  const pfeil = element('span', '‹ ');
  pfeil.setAttribute('aria-hidden', 'true');
  zurueck.append(pfeil, 'Projekte');
  ziel.replaceChildren(zurueck, abschnitt);
}

// Drei Lichter: oben ich, Mitte die KI, unten pausiert. Was die Farbe sagt, hört auch ein Vorleseprogramm.
function ampel(signal) {
  const e = element('span', '', `ampel ampel-${signal}`);
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', SIGNALE[signal]);
  e.append(element('i'), element('i'), element('i'));
  return e;
}

// Nur was nicht stimmt. Ein gesundes Projekt hat hier keine Zeile. Gleich auf Start- und Projektseite.
function warnTexte({ text, gestoertSeit, gescheitert, kopie, alter, gruppen, fehlt }) {
  const liste = [];
  if (gestoertSeit !== null) {
    liste.push(`Kopieren gestört, seit ${gestoertSeit} Tagen kein Lebenszeichen. Der Stand kann veraltet sein.`);
  } else if (gescheitert !== null) liste.push(warnungGescheitert(gescheitert));
  const grund = kopie?.grund;
  if (grund) {
    // Der Grund beginnt mit der Datei. Bei "plan/" und "fabrik/" ist STAND.md frisch, nur anderes nicht.
    const art = nurTeilweise(grund) ? 'Nur teilweise kopiert: ' : /^(?:Nicht kopiert|Die Angabe)/.test(grund) ? '' : 'Nicht kopiert: ';
    liste.push(art + grund);
  }
  if (text === null) liste.push('Die Datei STAND.md fehlt, noch nichts kopiert.');
  else if (kopie === null) liste.push('Die Datei kopie.json fehlt.');
  if (alter !== null) liste.push(`Der Stand ist ${alter} Tage alt.`);
  if (gruppen.sonst.length) liste.push('Etwas unter "Für den CEO" ist nicht zugeordnet.');
  if (fehlt.length) liste.push(`In STAND.md fehlt: ${fehlt.join(', ')}`);
  return liste;
}

// Die ganze Zeile ist der Link.
function zeile(p, gewaehlt) {
  const link = verweis('', anker(p), 'zeile');
  if (p === gewaehlt) link.setAttribute('aria-current', 'page');
  const inhalt = element('span', '', 'inhalt');
  inhalt.append(element('h3', p.name));
  const satz = ersterSatz(p.signal === 'gelb' ? p.naechster : p.kurz);
  if (satz) inhalt.append(element('span', satz, 'satz'));
  inhalt.append(element('span', grauZeile(p), 'grau'), ...warnTexte(p).map(text => element('span', text, 'warnung')));
  const pfeil = element('span', '›', 'pfeil');
  pfeil.setAttribute('aria-hidden', 'true');
  link.append(ampel(p.signal), inhalt, pfeil);
  const punkt = element('li');
  punkt.append(link);
  return punkt;
}

function projektgruppe(titel, projekte, gewaehlt, klasse) {
  const abschnitt = element('section', '', `gruppe-projekte ${klasse}`);
  abschnitt.append(element('h2', titel));
  if (projekte.length) {
    const liste = element('ul', '', 'kasten');
    liste.append(...projekte.map(p => zeile(p, gewaehlt)));
    abschnitt.append(liste);
  }
  return abschnitt;
}

// Oben, damit man ohne Scrollen sieht, was wartet. Weiß die App es nicht, sagt sie nicht "nichts" (B-058).
function gruppenDerStartseite({ oben, weitere, wartend, unklar, nichtKopiert, gestoert, gescheitert, meldungenUnlesbar }, gewaehlt) {
  const sicher = !(unklar.length || nichtKopiert.length || gestoert.length || gescheitert.length || meldungenUnlesbar);
  const titel = wartend.length ? 'Wartet auf dich' : sicher ? 'Nichts wartet auf dich' : 'Unklar, ob etwas auf dich wartet';
  return [
    ...(meldungenUnlesbar ? [element('p', 'Ob ein Kopieren gescheitert ist, lässt sich gerade nicht lesen.', 'warnung')] : []),
    projektgruppe(titel, oben, gewaehlt, wartend.length || !sicher ? 'wartet' : 'ruhig'),
    ...(weitere.length ? [projektgruppe('Weitere Projekte', weitere, gewaehlt, 'weitere')] : [])];
}

// Eine neue Idee gehört zu keinem Projekt, deshalb steht sie auf der Startseite.
function neueIdee() {
  const amPc = istPc(navigator.userAgent);
  const abschnitt = element('section', '', 'idee');
  const kasten = element('div', '', 'kasten');
  const starttext = element('details');
  starttext.append(element('summary', 'Starttext zeigen'), element('p', amPc ? HINWEIS.ideePc : HINWEIS.ideeHandy),
    ...zumKopieren(IDEE_TEXT));
  // Ohne neuen Tab, wie bei "Weiterarbeiten".
  kasten.append(verweis('Neue Idee besprechen', ideeLink(), 'knopf'), element('p', HINWEIS.idee, 'grau'), starttext);
  abschnitt.append(element('h2', 'Neue Idee'), kasten);
  return abschnitt;
}

export function zeigeUebersicht(ziel, daten, gewaehlt) {
  const { projekte, hinweis } = daten;
  ziel.replaceChildren(...(projekte.length ? gruppenDerStartseite(daten, gewaehlt) : []));
  if (hinweis) ziel.append(element('p', hinweis));
  ziel.append(neueIdee());
}

// Ab hier die Fabrik-Seite (Paket 038).
export const FABRIK_ANKER = '#fabrik';

// Ein Projekt an seiner Station, mit Ampel. Die ganze Fläche führt zum Projekt.
function station(p) {
  const link = verweis('', anker(p), 'station');
  const inhalt = element('span', '', 'inhalt');
  inhalt.append(element('span', p.name, 'name'), element('span', SIGNALE[p.signal], 'grau'));
  link.append(ampel(p.signal), inhalt);
  return link;
}

function phasenKarte({ nr, name, wer, projekte }) {
  const karte = element('li', '', 'phase');
  karte.append(element('h4', `${nr} ${name}`), element('p', wer, 'grau'), ...projekte.map(station));
  return karte;
}

function rollenKarte({ name, aufgabe, modell, aufwand, ki }) {
  const karte = element('li', '', 'rolle');
  const angabe = wert => wert || 'keine Angabe';
  karte.append(element('h4', name), element('p', aufgabe || 'Ohne Beschreibung.'),
    element('p', `Modell: ${angabe(modell)}`, 'grau'), element('p', `Aufwand: ${angabe(aufwand)}`, 'grau'),
    element('p', `KI: ${angabe(ki)}`, 'grau'));
  return karte;
}

function rollenTeil({ rollen, rollenHinweise, zuordnung }) {
  if (!rollen.length && !rollenHinweise.length) return [];
  const teile = [element('h3', 'Rollen', 'rollen-titel'), ...rollenHinweise.map(text => element('p', text, 'warnung'))];
  if (rollen.length) {
    const liste = element('ul', '', 'rollen');
    liste.append(...rollen.map(rollenKarte));
    teile.push(liste);
  }
  if (zuordnung.length) {
    const karte = element('div', '', 'block zuordnung');
    karte.append(element('h3', 'Zuordnung je KI'), ...zuordnung.flatMap(({ titel, stuecke }) =>
      [...(titel ? [element('h4', titel)] : []), ...fliesstext(stuecke)]));
    teile.push(karte);
  }
  return teile;
}

// Die App ändert selbst nichts, sie gibt nur den Text her.
function etwasAendern() {
  const details = element('details', '', 'aendern');
  details.append(element('summary', 'Etwas ändern', 'knopf'), ...zumKopieren(AENDERN_TEXT));
  return details;
}

export function zeigeFabrik(ziel, { fabrik, projekte }) {
  const { gruppen, ohne } = stationen(fabrik, projekte);
  const abschnitt = element('section', '', 'fabrik');
  const kopfzeile = element('div', '', 'fabrik-kopf');
  const titel = element('div');
  titel.append(element('h2', 'So läuft ein Produkt durch'));
  kopfzeile.append(titel, etwasAendern());
  abschnitt.append(kopfzeile);
  const sagt = [...(gruppen.some(g => g.phasen.some(p => p.tor)) ? ['An jedem gelben Tor entscheidest nur du.'] : []),
    ...(fabrik.version ? [`Gelesen aus Leitstand ${fabrik.version}.`] : [])];
  if (sagt.length) titel.append(element('p', sagt.join(' '), 'grau'));
  abschnitt.append(...fabrik.hinweise.map(text => element('p', text, 'warnung')));
  if (ohne.length) {
    const rest = element('div', '', 'ohne');
    rest.append(element('h3', 'Station nicht erkennbar', 'warnung'), ...ohne.map(station));
    abschnitt.append(rest);
  }
  for (const g of gruppen) {
    if (g.titel) abschnitt.append(element('h3', g.titel, 'abschnitt'));
    const reihe = element('ol', '', 'ablauf');
    reihe.append(...g.phasen.flatMap(p => [phasenKarte(p), ...(p.tor ? [element('li', p.tor, 'tor')] : [])]));
    abschnitt.append(reihe);
    if (g.rueckwege.length) {
      const liste = element('ul', '', 'rueckwege grau');
      liste.append(...g.rueckwege.map(text => element('li', text)));
      abschnitt.append(liste);
    }
  }
  abschnitt.append(...rollenTeil(fabrik));
  ziel.replaceChildren(abschnitt);
}
