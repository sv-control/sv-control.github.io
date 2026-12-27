import { kopierzeit, istPc, ORDNER_WURZEL } from './leser.js';
import { KI_NAME, HINWEIS, IDEE_TEXT, weiterLink, ideeLink, kopierText } from './ki.js';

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
function kasten({ wartend, unklar, nichtKopiert, teilweise, gestoert }) {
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
  if (teilweise.length) {
    abschnitt.append(element('p', `Stand kopiert, aber nicht alle Pakete oder das Backlog bei: ${namen(teilweise)}`, 'warnung'));
  }
  if (gestoert.length) abschnitt.append(element('p', `Kopieren gestört bei: ${namen(gestoert)}`, 'warnung'));
  return abschnitt;
}

// Das Ziel steht vor dem Klick als Text da: erst der Servername, darunter die ganze Adresse (Entscheidung 010).
function zielAngabe({ server, adresse }) {
  const ziel = element('p');
  ziel.append(element('code', adresse, 'adresse'));
  return [element('p', server, 'server'), ziel];
}

// Ein Knopf, der in einem neuen Tab öffnet. Angezeigte und geöffnete Adresse kommen aus demselben Wert.
function nachAussen(text, adresse) {
  const link = verweis(text, adresse, 'knopf');
  Object.assign(link, { target: '_blank', rel: 'noopener noreferrer' });
  return link;
}

// Öffnet nur die Seite bei GitHub. Gestartet wird dort von Hand, die App selbst startet nichts.
function jetztKopieren({ auftrag }) {
  if (!auftrag) return [];
  if (!auftrag.gueltig) {
    return [element('p', 'Kein Knopf "Jetzt kopieren": In projekte.md braucht dieses Projekt bei "Repo bei GitHub" '
      + 'eine Angabe in der Form "Konto/Repo".', 'warnung')];
  }
  const abschnitt = element('div', '', 'auftrag');
  abschnitt.append(...zielAngabe(auftrag), nachAussen('Jetzt kopieren', auftrag.adresse));
  return [abschnitt];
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
  abschnitt.append(...jetztKopieren(p));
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

// Name der KI und Ordner stehen vor dem Klick als Text da. Anzeige und Link kommen aus demselben Wert.
function zurKi(pfad) {
  const amPc = istPc(navigator.userAgent);
  const adresse = weiterLink(pfad, amPc);
  if (!adresse) {
    return [element('p', `Kein Knopf: In projekte.md steht für dieses Projekt kein gültiger Ordner direkt unter ${ORDNER_WURZEL}.`, 'warnung')];
  }
  const ordner = element('p', 'Ordner: ');
  ordner.append(element('code', pfad));
  const teile = [element('p', `KI: ${KI_NAME}`), ordner, element('p', amPc ? HINWEIS.pc : HINWEIS.handy)];
  if (!amPc) {
    const kurz = element('p');
    kurz.append(element('code', pfad.slice(ORDNER_WURZEL.length + 1)));
    teile.push(kurz);
  }
  // Ohne neuen Tab: Die App übernimmt die Adresse, die Seite bleibt stehen.
  return [...teile, verweis('Weiterarbeiten', adresse, 'knopf')];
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

function weiterarbeiten({ pfad }) {
  const abschnitt = block('Zum Weiterarbeiten', ...zurKi(pfad),
    ...zumKopieren(kopierText(pfad)));
  // "Oder" nur, wenn darüber ein Knopf steht.
  const mitKnopf = abschnitt.querySelector('.knopf') !== null;
  abschnitt.querySelector('pre').before(element('p', mitKnopf ? 'Oder den Text kopieren:' : 'Den Text kopieren:'));
  abschnitt.classList.add('weiter');
  return abschnitt;
}

function oeffnen({ programm }) {
  if (!programm) return [];
  const { gueltig, router, adresse, server, lokal, nurPc } = programm;
  let inhalt;
  if (router) {
    inhalt = [element('p', 'Kein Knopf: Die Adresse in projekte.md führt zu deinem Router (fritz.box). '
      + 'Solche Adressen öffnet die App nicht.', 'warnung')];
  } else if (!gueltig) {
    inhalt = [element('p', 'Kein Knopf: In projekte.md braucht dieses Projekt eine Adresse mit https oder http://localhost '
      + 'und bei "Erreichbar" den Wert "überall" oder "nur am PC".', 'warnung')];
  } else if (nurPc && !istPc(navigator.userAgent)) {
    inhalt = [element('p', 'Das geht nur am PC.')];
  } else {
    inhalt = [...zielAngabe({ server, adresse }), ...(lokal ? [element('p', 'Das Programm muss am PC laufen.')] : []),
      nachAussen('Öffnen', adresse)];
  }
  const abschnitt = block('Das fertige Programm', ...inhalt);
  abschnitt.classList.add('programm');
  return [abschnitt];
}

export const backlogAnker = p => `${anker(p)}/backlog`;

const OHNE_BACKLOG = 'Für dieses Projekt fehlt das Backlog (backlog.md).';

function zumBacklog(p) {
  const b = p.backlog;
  if (!b) return block('Backlog', element('p', OHNE_BACKLOG, 'warnung'));
  const offen = `${b.entscheiden.length} zu entscheiden${b.sonst.length ? `, ${b.sonst.length} nicht zugeordnet` : ''}`;
  return block('Backlog', verweis(`Backlog ansehen: ${offen}`, backlogAnker(p), 'knopf'));
}

export const paketeAnker = p => `${anker(p)}/pakete`;
// Nur die Nummer steht in der Adresse. Haben zwei Dateien dieselbe, zählt die Stelle dahinter.
export function paketAnker(p, paket) {
  const gleiche = p.pakete.filter(x => x.nr === paket.nr);
  return `${anker(p)}/paket/${paket.nr}${gleiche.length > 1 ? `-${gleiche.indexOf(paket) + 1}` : ''}`;
}

// Eine Nummer steht nie allein.
const paketName = ({ nr, titel }) => `Paket ${nr}: ${titel || 'Titel fehlt'}`;
const OHNE_PAKETE = 'Für dieses Projekt sind keine Pakete (plan/NNN-titel.md) kopiert.';

function zuDenPaketen(p) {
  if (!p.pakete.length) return block('Pakete', element('p', OHNE_PAKETE, 'warnung'));
  const fertig = p.pakete.filter(x => x.fertig).length;
  const luecken = p.pakete.filter(x => x.fehlt.length);
  return block('Pakete', verweis(`Pakete ansehen: ${fertig} von ${p.pakete.length} fertig`, paketeAnker(p), 'knopf'),
    ...(luecken.length ? [element('p', `Angaben fehlen bei ${luecken.length === 1 ? 'einem Paket' : `${luecken.length} Paketen`}:`, 'warnung'),
      aufzaehlung(luecken.map(x => `${paketName(x)} (${x.fehlt.join(', ')})`))] : []));
}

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

export function zeigeProjekt(ziel, p) {
  const abschnitt = element('section', '', 'projekt');
  abschnitt.append(element('h2', p.name), ...angaben(p));
  abschnitt.append(...jetztKopieren(p));
  if (p.text !== null) {
    const ganz = element('details');
    ganz.append(element('summary', 'Ganzen Stand zeigen'), element('pre', p.text));
    abschnitt.append(
      block('Nächster Schritt', ...(p.schritt.length ? fliesstext(p.schritt) : [fehlt('Der Abschnitt "Nächster Schritt"')])),
      weiterarbeiten(p),
      ...oeffnen(p),
      zuDenPaketen(p),
      zumBacklog(p),
      punktliste('Ausprobieren', p.gruppen.ausprobieren, 'Die Zeile "Ausprobieren"'),
      punktliste('Entscheiden', p.gruppen.entscheiden, 'Die Zeile "Entscheiden"'),
      ...(p.gruppen.sonst.length ? [block('Nicht zugeordnet',
        element('p', 'Unter "Für den CEO", aber weder bei Ausprobieren noch bei Entscheiden:', 'warnung'), aufzaehlung(p.gruppen.sonst))] : []),
      punktliste('Offen und Risiken', p.risiken, 'Der Abschnitt "Offen und Risiken"'),
      ganz,
    );
  } else {
    abschnitt.append(element('p', 'Die Datei STAND.md fehlt.', 'warnung'), weiterarbeiten(p), ...oeffnen(p), zuDenPaketen(p), zumBacklog(p));
  }
  ziel.replaceChildren(verweis('Zurück zu den Projekten', '#', 'zurueck'), abschnitt);
}

// Eine neue Idee gehört zu keinem Projekt, deshalb steht sie auf der Startseite.
function neueIdee() {
  const amPc = istPc(navigator.userAgent);
  const abschnitt = element('section', '', 'idee');
  // Ohne neuen Tab, wie bei "Weiterarbeiten".
  abschnitt.append(element('h2', 'Neue Idee'), element('p', `KI: ${KI_NAME}`), element('p', amPc ? HINWEIS.ideePc : HINWEIS.ideeHandy),
    verweis('Neue Idee besprechen', ideeLink(), 'knopf'), ...zumKopieren(IDEE_TEXT));
  return abschnitt;
}

export function zeigeUebersicht(ziel, daten) {
  const { projekte, hinweis } = daten;
  ziel.replaceChildren(...(projekte.length ? [kasten(daten), ...projekte.map(karte)] : []));
  if (hinweis) ziel.append(element('p', hinweis));
  ziel.append(neueIdee());
}
