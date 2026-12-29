import { istPc, startSatz, zeigtSprint, sprintFortschritt, grauZeile, kopfZeile, mehrZeilen, warnungGescheitert, nurTeilweise, ORDNER_WURZEL } from './leser.js';
import { stationen } from './fabrik.js';
import { planung, leereAuswahl, waehleOption, waehlbare, schalte, gewaehlt as auswahlStand, sprintGruppen } from './sprint.js';
import { KI_ORDNER, HINWEIS, IDEE_TEXT, AENDERN_TEXT, weiterLink, ideeLink, kopierText, sprintText, sprintLink, AN_KI } from './ki.js';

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

// Eine Tabelle als Liste: je Zeile ein Punkt, je Zelle eine Zeile mit ihrer Überschrift. So rollt am Handy nichts
// seitlich (B-142).
function tabelle({ kopf, zeilen }) {
  const liste = element('ul', '', 'tabelle');
  liste.append(...zeilen.map(zellen => {
    const punkt = element('li');
    zellen.forEach((zelle, i) => {
      if (!zelle) return;
      const feld = element('div');
      if (kopf[i]) feld.append(element('span', `${kopf[i]}: `, 'spalte'));
      feld.append(zelle);
      punkt.append(feld);
    });
    return punkt;
  }).filter(punkt => punkt.hasChildNodes()));
  return liste;
}

// Absätze, Listen und Tabellen in der Reihenfolge des Stands.
function fliesstext(stuecke) {
  const teile = [];
  let art = 'p';
  for (const stueck of stuecke) {
    if (stueck.art === 'p') teile.push(element('p', stueck.text));
    else if (stueck.art === 'tabelle') teile.push(tabelle(stueck));
    else {
      if (art !== stueck.art) teile.push(element(stueck.art));
      teile.at(-1).append(element('li', stueck.text));
    }
    art = stueck.art;
  }
  return teile;
}

const OHNE_ORDNER = `Kein Knopf: In projekte.md steht für dieses Projekt kein gültiger Ordner direkt unter ${ORDNER_WURZEL}.`;

// Was beim Knopf zur KI steht: ihr Name und der Ordner, am Handy auch sein kurzer Name zum Auswählen.
function zielOrdner(pfad, amPc) {
  const ordner = element('p');
  ordner.append(element('code', pfad));
  const ziel = [element('p', KI_ORDNER), ordner];
  if (!amPc) {
    const kurz = element('p', `${HINWEIS.handy} `);
    kurz.append(element('code', pfad.slice(ORDNER_WURZEL.length + 1)));
    ziel.push(kurz);
  }
  return ziel;
}

// Name der KI und Ordner stehen beim Knopf. Anzeige und Link kommen aus demselben Wert.
function weiterarbeiten({ pfad }) {
  const amPc = istPc(navigator.userAgent);
  const adresse = weiterLink(pfad, amPc);
  if (!adresse) return hinweis('weiter', OHNE_ORDNER);
  // Ohne neuen Tab: Die App übernimmt die Adresse, die Seite bleibt stehen.
  return aktion('weiter', verweis('Weiterarbeiten', adresse, 'knopf haupt'), ...zielOrdner(pfad, amPc));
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
export const sprintAnker = p => `${anker(p)}/sprint`;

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

function paketZeile(p, paket) {
  const zeile = element('li');
  const link = verweis('', paketAnker(p, paket));
  link.append(element('strong', paketName(paket)), element('span', `Stand: ${paket.stand || 'fehlt'}`),
    element('span', paket.nutzen || 'Nutzen fehlt'));
  zeile.append(link);
  if (paket.fehlt.length) zeile.append(element('p', `Im Paket fehlt: ${paket.fehlt.join(', ')}`, 'warnung'));
  return zeile;
}

// Die Überschrift einer Gruppe: je Backlog-Eintrag Nummer und Titel, darunter seine Pakete.
function paketGruppe(p, { eintraege, pakete }) {
  const gruppe = element('div', '', 'paketgruppe');
  const namen = eintraege.length ? eintraege.map(e => `${e.nr} · ${e.titel}`) : ['Ohne Backlog-Eintrag'];
  const liste = element('ul', '', 'pakete');
  liste.append(...pakete.map(paket => paketZeile(p, paket)));
  gruppe.append(...namen.map(name => element('h3', name)), liste);
  return gruppe;
}

// Ein Sprint zum Aufklappen. Nummer, Fortschritt und Ziel stehen auch zugeklappt da.
function sprintBlock(p, { nummer, anzahl, fertig, unvollstaendig, gruppen }, offen) {
  const reihe = element('summary', '', 'reihe');
  const inhalt = element('span', '', 'inhalt');
  inhalt.append(element('span', nummer === null ? 'Ohne Sprint' : `Sprint ${nummer}`, 'name'),
    element('span', `${fertig} von ${anzahl} ${anzahl === 1 ? 'Paket' : 'Paketen'} fertig`, 'grau'));
  if (nummer !== null) {
    const zielText = p.ziele?.get(nummer);
    inhalt.append(element('span', zielText || 'Ziel nicht im Zwischenlager', zielText ? 'sprintziel' : 'sprintziel grau'));
  }
  // Zugeklappt wären die Hinweise bei den Paketen sonst nicht zu finden.
  if (unvollstaendig) inhalt.append(element('span', `bei ${unvollstaendig} fehlen Angaben`, 'warnung'));
  const pfeil = element('span', '\u203a', 'pfeil');
  pfeil.setAttribute('aria-hidden', 'true');
  reihe.append(inhalt, pfeil);
  const block = element('details', '', 'sprint-block');
  block.open = offen;
  block.append(reihe, ...gruppen.map(g => paketGruppe(p, g)));
  return block;
}

export function zeigePakete(ziel, p) {
  const abschnitt = element('section', '', 'projekt');
  abschnitt.append(element('h2', `${p.name}: Pakete`));
  // Wurde beim Kopieren etwas zurückgehalten, fehlt hier vielleicht ein Paket oder es ist alt.
  if (p.kopie?.grund) abschnitt.append(element('p', p.kopie.grund, 'warnung'));
  if (!p.pakete.length) abschnitt.append(element('p', OHNE_PAKETE, 'warnung'));
  // Offen ist nur der erste: der neueste Sprint.
  else abschnitt.append(...sprintGruppen(p.pakete, p.backlog).map((s, stelle) => sprintBlock(p, s, stelle === 0)));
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

// Die fünf Wörter (Paket 042), in der Reihenfolge von Balken und Karte.
const ZUSTAENDE = [
  ['fertig', 'Fertig', 'ist umgesetzt'],
  ['sprint', 'Im Sprint', 'wird gerade gebaut'],
  ['offen', 'Offen', 'du entscheidest am Sprintanfang'],
  ['spaeter', 'Später', 'bewusst zurückgestellt'],
  ['verworfen', 'Verworfen', 'wird nicht gebaut'],
];
const OFFEN_SICHTBAR = 3;

// Titel, darunter Nummer, Priorität und Herkunft. Mit Beschreibung ist die ganze Zeile zum Aufklappen.
function eintrag({ nr, titel, rest, prio, herkunft, zusatz, pakete = [] }) {
  const angaben = [element('span', titel, 'name'), element('span', [nr, prio, herkunft].filter(Boolean).join(', '), 'grau'),
    ...(zusatz ? [element('span', zusatz, 'grau')] : []),
    ...pakete.map(p => element('span', `Paket ${p.nr}, Stand: ${p.stand || 'fehlt'}`, 'grau'))];
  const zeile = element('li');
  const kopf = element(rest ? 'summary' : 'div', '', 'eintrag');
  kopf.append(...angaben);
  if (!rest) zeile.append(kopf);
  else {
    const mehr = element('details');
    mehr.append(kopf, element('p', rest, 'beschreibung'));
    zeile.append(mehr);
  }
  return zeile;
}

function eintragsliste(eintraege) {
  const liste = element('ul');
  liste.append(...eintraege.map(eintrag));
  return liste;
}

// Balken und Zeilen. Nicht Zugeordnete haben nur dann eine Zeile und ein Stück im Balken, wenn es welche gibt.
function fortschritt(b) {
  const arten = [...ZUSTAENDE, ...(b.sonst.length ? [['sonst', 'Nicht zugeordnet', 'siehe darunter']] : [])];
  const balken = element('div', '', 'balken');
  // Dieselben Zahlen stehen darunter als Text.
  balken.setAttribute('aria-hidden', 'true');
  balken.append(...arten.filter(([art]) => b[art].length).map(([art]) => {
    const stueck = element('i', '', `farbe-${art}`);
    stueck.style.flexGrow = b[art].length;
    return stueck;
  }));
  const zeilen = element('ul');
  zeilen.append(...arten.map(([art, wort, erklaerung]) => {
    const zeile = element('li', '', `zahl-${art}`);
    const farbe = element('i', '', `farbe-${art}`);
    farbe.setAttribute('aria-hidden', 'true');
    const text = element('span', '', 'wort');
    text.append(wort, ' ', element('span', erklaerung, 'grau'));
    zeile.append(farbe, text, element('strong', String(b[art].length)));
    return zeile;
  }));
  const karte = element('div', '', 'kasten fortschritt');
  karte.append(element('p', `${b.fertig.length} von ${b.anzahl} fertig`, 'summe'), balken, zeilen);
  return karte;
}

function backlogGruppe(art, titel, ...inhalt) {
  const abschnitt = element('section', '', `backlog-gruppe gruppe-${art}`);
  const karte = element('div', '', 'kasten');
  karte.append(...inhalt);
  abschnitt.append(element('h3', titel), karte);
  return abschnitt;
}

function offene(eintraege) {
  if (!eintraege.length) return [element('p', 'nichts', 'leer')];
  const inhalt = [eintragsliste(eintraege.slice(0, OFFEN_SICHTBAR))];
  const rest = eintraege.slice(OFFEN_SICHTBAR);
  if (rest.length) {
    const mehr = element('details', '', 'weitere-punkte');
    mehr.append(element('summary', `${rest.length} weitere anzeigen`), eintragsliste(rest));
    inhalt.push(mehr);
  }
  return inhalt;
}

// Eine zugeklappte Zeile unter "Der Rest".
function restZeile(art, wort, grau, eintraege) {
  const reihe = element('summary', '', 'reihe');
  const inhalt = element('span', '', 'inhalt');
  inhalt.append(element('span', `${wort} (${eintraege.length})`, 'name'), element('span', grau, 'grau'));
  const pfeil = element('span', '›', 'pfeil');
  pfeil.setAttribute('aria-hidden', 'true');
  reihe.append(inhalt, pfeil);
  const mehr = element('details', '', `rest-${art}`);
  mehr.append(reihe, eintraege.length ? eintragsliste(eintraege) : element('p', 'nichts', 'leer'));
  return mehr;
}

export function zeigeBacklog(ziel, p) {
  const abschnitt = element('section', '', 'projekt backlog');
  abschnitt.append(element('h2', 'Backlog'));
  if (p.gestoertSeit !== null) abschnitt.append(element('p', warnungGestoert(p.gestoertSeit), 'warnung'));
  // Wurde beim Kopieren etwas zurückgehalten, kann das Backlog hier alt sein.
  if (p.kopie?.grund) abschnitt.append(element('p', p.kopie.grund, 'warnung'));
  const b = p.backlog;
  if (!b) abschnitt.append(element('p', OHNE_BACKLOG, 'warnung'));
  else {
    if (b.ohneTabelle) abschnitt.append(element('p', 'In backlog.md ist keine Tabelle in der Form des Leitstands zu finden.', 'warnung'));
    abschnitt.append(fortschritt(b));
    if (b.sonst.length) {
      const liste = element('ul');
      // Text steht so da, wie er ist. Eine erkannte Zeile sieht aus wie die anderen Einträge (B-077).
      liste.append(...b.sonst.map(s => (typeof s === 'string' ? element('li', s, 'eintrag')
        : eintrag({ titel: s.text, rest: s.rest, prio: s.prio && `Priorität: ${s.prio}` }))));
      abschnitt.append(backlogGruppe('sonst', `Nicht zugeordnet (${b.sonst.length})`, liste));
    }
    abschnitt.append(
      backlogGruppe('sprint', `Im Sprint (${b.sprint.length})`,
        b.sprint.length ? eintragsliste(b.sprint) : element('p', 'Gerade wird nichts gebaut.', 'leer')),
      backlogGruppe('offen', `Offen (${b.offen.length})`, ...offene(b.offen)),
      backlogGruppe('rest', 'Der Rest',
        restZeile('spaeter', 'Später', 'bewusst zurückgestellt', b.spaeter),
        restZeile('fertig', 'Fertig', 'mit Paketnummer', b.fertig),
        restZeile('verworfen', 'Verworfen', 'wird nicht gebaut', b.verworfen)),
    );
  }
  ziel.replaceChildren(zurueckLink(p.name, anker(p)), abschnitt);
}

// Ab hier "Sprint planen" (Paket 044).
function optionsKarte(option, plan, ...davor) {
  const zustand = nr => plan.zeilen.find(z => z.nr === nr);
  const liste = element('ul');
  liste.append(...option.eintraege.map(({ nr, titel }) => {
    const z = zustand(nr);
    return element('li', `${nr}: ${titel}${z && !z.waehlbar ? ` (nicht wählbar: ${z.zustand})` : ''}`);
  }));
  const karte = element('div', '', 'block option');
  karte.dataset.option = option.buchstabe;
  const angabe = (name, ...inhalt) => [element('h4', name), ...inhalt];
  karte.append(element('h3', `Option ${option.buchstabe}: ${option.titel || 'Titel fehlt'}`), ...davor,
    ...(option.ziel ? angabe('Sprintziel', element('p', option.ziel)) : []),
    ...(option.eintraege.length ? angabe('Einträge', liste) : []),
    ...(option.ausprobieren.length ? angabe('Danach kannst du ausprobieren', aufzaehlung(option.ausprobieren)) : []),
    ...(option.bleibt ? angabe('Bleibt liegen', element('p', option.bleibt)) : []));
  return karte;
}

// Die ganze Zeile ist die Beschriftung des Kästchens.
function wahlzeile({ nr, titel, vorschlag, grund, zustand, waehlbar }) {
  const kasten = element('input');
  kasten.type = 'checkbox';
  kasten.value = nr;
  kasten.disabled = !waehlbar;
  const inhalt = element('span', '', 'inhalt');
  inhalt.append(element('span', `${nr} · ${titel || 'Titel fehlt'}`, 'name'),
    element('span', [vorschlag && `Vorschlag: ${vorschlag}`, grund].filter(Boolean).join(', '), 'grau'),
    element('span', `Im Backlog: ${zustand}${waehlbar ? '' : ', nicht wählbar'}`, 'grau'));
  const beschriftung = element('label');
  beschriftung.append(kasten, inhalt);
  const zeile = element('li');
  zeile.append(beschriftung);
  return zeile;
}

// Was in der Karte unter der Auswahl steht (Paket 045): erst der ganze Text, dann der Knopf, dann der Ausweg zum Kopieren.
function anKi(pfad, auswahl, leereOption) {
  if (!auswahl.nummern.length) {
    const grund = leereOption
      ? `Option ${auswahl.option} hat keinen wählbaren Eintrag. Wähle eine andere Option oder einzelne Einträge.`
      : 'Wähle zuerst eine Option oder einzelne Einträge.';
    return [element('p', `Noch kein Knopf: ${grund}`, 'grau')];
  }
  const inhalt = sprintText(auswahl);
  if (!inhalt) return [element('p', 'Kein Knopf: Sprint-Nummer, Option oder Eintragsnummern haben nicht die feste Form.', 'warnung')];
  const amPc = istPc(navigator.userAgent);
  const adresse = sprintLink(pfad, amPc, auswahl);
  const [lesbar, taste, rueckmeldung] = zumKopieren(inhalt);
  const knopf = adresse
    ? aktion('weiter', verweis(AN_KI.knopf, adresse, 'knopf haupt'), ...zielOrdner(pfad, amPc))
    : element('p', OHNE_ORDNER, 'warnung');
  return [lesbar, knopf, taste, rueckmeldung];
}

// Mit der Tastatur angewählt, darf ein Kästchen nicht hinter der Leiste unten verschwinden. Ein Klick mit
// der Maus rollt nichts. Erst im nächsten Bild: Dann hat der Browser selbst schon gerollt.
function vorDieLeiste(ziel, leiste) {
  requestAnimationFrame(() => {
    if (!ziel?.matches('.wahlliste input:focus-visible')) return;
    const { top, bottom } = ziel.getBoundingClientRect();
    const verdeckt = bottom - leiste.getBoundingClientRect().top;
    // Nie so weit, dass das Kästchen oben aus dem Bild rutscht.
    if (verdeckt > 0) window.scrollBy(0, Math.min(Math.ceil(verdeckt) + 8, Math.floor(top)));
  });
}

// "B-101" bleibt in einer Zeile: Der Browser darf sonst am Bindestrich trennen. Der Text selbst bleibt gleich.
function nummernZusammen(wurzel) {
  const gang = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  const texte = [];
  while (gang.nextNode()) texte.push(gang.currentNode);
  for (const knoten of texte) {
    const stuecke = knoten.data.split(/(B-\d{3,4})/);
    if (stuecke.length < 2 || knoten.parentElement.classList.contains('nr')) continue;
    knoten.replaceWith(...stuecke.map((stueck, i) => (i % 2 ? element('span', stueck, 'nr') : stueck)));
  }
}

// Gemerkt wird die Auswahl am Sprint-Vorschlag, nicht in der Seite: Beim Drehen zeichnet die App neu.
function auswaehlen(p, abschnitt) {
  const { sprint } = p;
  const plan = planung(sprint, p.backlog);
  sprint.auswahl ??= leereAuswahl();
  const { auswahl } = sprint;
  const leiste = element('div', '', 'auswahl');
  const stand = element('div');
  stand.setAttribute('role', 'status');
  leiste.append(stand);
  const uebergabe = block(AN_KI.titel);
  uebergabe.classList.add('an-ki');
  // Rollt auf der Seite (Paket 049). Kein "#"-Link: Daran erkennt die App ihre Seiten.
  const zurKarte = element('button', `Zu "${AN_KI.titel}"`);
  zurKarte.type = 'button';
  zurKarte.addEventListener('click', () => uebergabe.scrollIntoView());
  const knoepfe = [];

  const auffrischen = () => {
    const { option, geaendert, nummern } = auswahlStand(auswahl, plan);
    for (const kasten of abschnitt.querySelectorAll('input[type=checkbox]')) kasten.checked = nummern.includes(kasten.value);
    for (const [knopf, buchstabe] of knoepfe) knopf.setAttribute('aria-pressed', String(buchstabe === option));
    const anzahl = `${nummern.length} ${nummern.length === 1 ? 'Eintrag' : 'Einträge'}`;
    const wahl = option ? `Option ${option}${geaendert ? ', geändert' : ''}, ` : '';
    stand.replaceChildren(element('p', option || nummern.length ? `Ausgewählt: ${wahl}${anzahl}` : 'Noch nichts ausgewählt.', 'summe'),
      ...(nummern.length ? [element('p', nummern.join(', '), 'grau')] : []));
    if (!nummern.length) zurKarte.remove();
    else if (!zurKarte.isConnected) leiste.append(zurKarte);
    // Anzeige und Link entstehen bei jeder Änderung neu aus derselben Auswahl.
    const leereOption = option !== null && !waehlbare(plan, option).length;
    uebergabe.replaceChildren(uebergabe.firstChild, ...anKi(p.pfad, { nummer: sprint.nummer, option, nummern }, leereOption));
    nummernZusammen(leiste);
    nummernZusammen(uebergabe);
    // Die Leiste wächst mit der Auswahl und darf das angewählte Kästchen nicht verdecken.
    vorDieLeiste(document.activeElement, leiste);
  };

  if (!p.backlog) abschnitt.append(element('p', `${OHNE_BACKLOG} Deshalb ist nichts wählbar.`, 'warnung'));
  abschnitt.append(...plan.optionen.map(option => {
    const knopf = element('button', `Option ${option.buchstabe} wählen`);
    knopf.type = 'button';
    knopf.addEventListener('click', () => {
      waehleOption(auswahl, plan, option.buchstabe);
      auffrischen();
    });
    knoepfe.push([knopf, option.buchstabe]);
    return optionsKarte(option, plan, knopf);
  }));
  if (sprint.empfehlung.length) abschnitt.append(block('Empfehlung', ...fliesstext(sprint.empfehlung)));
  if (plan.fehlen.length) {
    abschnitt.append(element('p', `Offen im Backlog, fehlt im Vorschlag: ${plan.fehlen.map(e => `${e.nr} ${e.titel}`).join(', ')}`, 'warnung'));
  }
  if (plan.zeilen.length) {
    const liste = element('ul', '', 'kasten wahlliste');
    liste.append(...plan.zeilen.map(wahlzeile));
    liste.addEventListener('change', ereignis => {
      schalte(auswahl, plan, ereignis.target.value);
      auffrischen();
    });
    liste.addEventListener('focusin', ereignis => vorDieLeiste(ereignis.target, leiste));
    abschnitt.append(element('h3', 'Alle offenen und späteren Einträge', 'gruppe'), liste);
  }
  abschnitt.append(leiste, uebergabe);
  auffrischen();
}

export function zeigeSprint(ziel, p) {
  const { sprint } = p;
  const abschnitt = element('section', '', 'projekt sprint');
  abschnitt.append(element('h2', 'Sprint planen'), element('p', `Sprint ${sprint.nummer}`, 'grau'));
  // Wurde beim Kopieren etwas zurückgehalten, kann der Vorschlag hier alt sein.
  if (p.kopie?.grund) abschnitt.append(element('p', p.kopie.grund, 'warnung'));
  if (sprint.art === 'vorschlag') {
    if (sprint.fehlt.length) {
      abschnitt.append(element('p', `In der Sprint-Datei fehlt oder ist unlesbar: ${sprint.fehlt.join('; ')}`, 'warnung'));
    }
    auswaehlen(p, abschnitt);
  } else if (sprint.art === 'entschieden') {
    abschnitt.append(block('Entscheidung', element('p', sprint.stand)));
    const option = sprint.optionen.find(o => o.buchstabe === sprint.gewaehlt);
    if (option) abschnitt.append(optionsKarte(option, { zeilen: [] }));
  } else abschnitt.append(element('p', 'Es gibt keinen offenen Vorschlag.'));
  nummernZusammen(abschnitt);
  ziel.replaceChildren(zurueckLink(p.name, anker(p)), abschnitt);
}

// "‹ Name": Der Pfeil ist nur Zierde.
function zurueckLink(text, ziel, klasse = '') {
  const link = verweis('', ziel, `zurueck klein ${klasse}`.trim());
  const pfeil = element('span', '‹ ');
  pfeil.setAttribute('aria-hidden', 'true');
  link.append(pfeil, text);
  return link;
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
    const ziel = { pakete: paketeAnker, backlog: backlogAnker, sprint: sprintAnker }[art];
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
  const sprint = zeigtSprint(p)
    ? [element('p', sprintFortschritt(p.laufend), 'sprintlauf'), element('p', `Ziel: ${p.laufend.ziel}`, 'grau')] : [];
  angaben.append(element('h2', p.name), ...sprint, element('p', SIGNALE[p.signal], 'dran'), element('p', kopfZeile(p), 'grau'));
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
  ziel.replaceChildren(zurueckLink('Projekte', '#', 'projekte'), abschnitt);
}

// Drei Lichter: oben ich, Mitte die KI, unten pausiert. Was die Farbe sagt, hört auch ein Vorleseprogramm.
function ampel(signal) {
  const e = element('span', '', `ampel ampel-${signal}`);
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', SIGNALE[signal]);
  e.append(element('i'), element('i'), element('i'));
  return e;
}

const warnungGestoert = tage => `Kopieren gestört, seit ${tage} Tagen kein Lebenszeichen. Der Stand kann veraltet sein.`;

// Nur was nicht stimmt. Ein gesundes Projekt hat hier keine Zeile. Gleich auf Start- und Projektseite.
function warnTexte({ text, gestoertSeit, gescheitert, ohneLebenszeichen, kopie, alter, gruppen, fehlt }) {
  const liste = [];
  if (gestoertSeit !== null) {
    liste.push(warnungGestoert(gestoertSeit));
  } else if (gescheitert !== null) liste.push(warnungGescheitert(gescheitert));
  if (ohneLebenszeichen) {
    liste.push('In kopie.json fehlt die Zeit des Lebenszeichens oder sie ist unlesbar. Der Stand kann veraltet sein.');
  }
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
  const satz = startSatz(p);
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
function gruppenDerStartseite({ oben, weitere, wartend, unklar, nichtKopiert, gestoert, gescheitert, ohneZeit, meldungenUnlesbar }, gewaehlt) {
  const sicher = !(unklar.length || nichtKopiert.length || gestoert.length || gescheitert.length || ohneZeit.length
    || meldungenUnlesbar);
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

// Ein Projekt mit Ampel, an seiner Station oder unter "Pausiert". Die ganze Fläche führt zum Projekt.
function station(p, grau = SIGNALE[p.signal]) {
  const link = verweis('', anker(p), 'station');
  const inhalt = element('span', '', 'inhalt');
  inhalt.append(element('span', p.name, 'name'), element('span', grau, 'grau'));
  link.append(ampel(p.signal), inhalt);
  return link;
}

function phasenKarte({ nr, name, wer, projekte }) {
  const karte = element('li', '', 'phase');
  karte.append(element('h4', `${nr} ${name}`), element('p', wer, 'grau'), ...projekte.map(x => station(x)));
  return karte;
}

// Nur wenn etwas ruht (Paket 072). Die Überschrift sagt "pausiert", darunter steht die letzte Phase.
function ruhendTeil(pausiert) {
  if (!pausiert.length) return [];
  const teil = element('div', '', 'pausiert');
  const karte = element('div', '', 'ruhend');
  karte.append(...pausiert.map(p => station(p, p.letztePhase === null ? 'Phase nicht erkennbar' : `Zuletzt: Phase ${p.letztePhase}`)));
  teil.append(element('h3', 'Pausiert', 'abschnitt'), karte);
  return [teil];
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
  const { gruppen, ohne, pausiert } = stationen(fabrik, projekte);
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
    rest.append(element('h3', 'Station nicht erkennbar', 'warnung'), ...ohne.map(x => station(x)));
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
  abschnitt.append(...ruhendTeil(pausiert), ...rollenTeil(fabrik));
  ziel.replaceChildren(abschnitt);
}
