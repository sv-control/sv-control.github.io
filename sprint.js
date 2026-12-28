// Sprint-Vorschlag (Paket 044, Entscheidung 013): reine Funktionen. Text hinein, Optionen, Tabelle und Hinweise heraus.
// Die Form der Datei ist fest (Regeln des Produkts, "Sprint-Vorschlag"). Alles daraus ist fremder Text.
import { absatz, feld, ohneZeichen, teile } from './leser.js';

const DATEI = /^sprint-(\d+)\.md$/;
const NUMMER = /^B-\d{3,4}$/;
const OPTION = /^##[ \t]+Option[ \t]+([A-C])\b[ \t]*:?[ \t]*(.*)$/;
// Sieht wie die Überschrift einer Option aus ("### Option C", "## Option d"), nicht aber "Optionen".
const WIE_OPTION = /^[ \t]*#+[ \t]*\*{0,2}Option[A-Z]?(?!\p{L})/iu;
const PUNKT = /^[ \t]*[-*+][ \t]+(.*)$/;
// Die Angaben einer Option, in der Reihenfolge der Datei.
const TEILE = [['ziel', 'Sprintziel'], ['eintraege', 'Einträge'], ['ausprobieren', 'Danach kannst du ausprobieren'],
  ['bleibt', 'Bleibt liegen']];

// Nur die Datei mit der höchsten Nummer direkt im Ordner des Projekts. null: keine da.
export function findeSprint(dateien, ordner) {
  const vorne = `${ordner}/`;
  const [neueste] = [...dateien.keys()]
    .filter(pfad => pfad.startsWith(vorne) && DATEI.test(pfad.slice(vorne.length)))
    .map(pfad => ({ pfad, nummer: DATEI.exec(pfad.slice(vorne.length))[1] }))
    .sort((a, b) => Number(b.nummer) - Number(a.nummer));
  return neueste ? leseSprint(neueste.nummer, dateien.get(neueste.pfad)) : null;
}

// Die Abschnitte ab "##", je mit ihrer Überschriftzeile. Auch eine verschriebene Option beginnt einen:
// Ihre Angaben dürfen nicht die der Option davor ersetzen.
function abschnitte(zeilen) {
  const liste = [];
  for (const zeile of zeilen) {
    if (/^##?[ \t]/.test(zeile) || WIE_OPTION.test(zeile)) liste.push({ kopf: zeile, zeilen: [] });
    else liste.at(-1)?.zeilen.push(zeile);
  }
  return liste;
}

function leseOption(buchstabe, titel, zeilen, fehlt) {
  const werte = new Map(); // Name der Angabe zu ihren Zeilen
  let laufend = null;
  for (const zeile of zeilen) {
    const marke = /^\*\*([^*]+?):?\*\*:?[ \t]*(.*)$/.exec(zeile.trim());
    if (marke) {
      laufend = [marke[2]];
      werte.set(marke[1].trim(), laufend);
    } else laufend?.push(zeile);
  }
  const von = name => werte.get(name) ?? [];
  // Ein Absatz: bis zur ersten Leerzeile nach seinem Anfang.
  const absatz = name => {
    const alle = von(name).map(z => z.trim());
    const rest = alle.slice(Math.max(alle.findIndex(Boolean), 0));
    const ende = rest.indexOf('');
    return ohneZeichen(rest.slice(0, ende < 0 ? undefined : ende).join(' '));
  };
  const punkte = name => von(name).map(z => ohneZeichen(PUNKT.exec(z)?.[1] ?? '')).filter(Boolean);

  const eintraege = [];
  const unlesbar = [];
  for (const punkt of punkte('Einträge')) {
    const [, nr, kurz] = /^(B-\d{3,4})(?!\d)[ \t]*[:–-]?[ \t]*(.*)$/.exec(punkt) ?? [];
    if (!nr) unlesbar.push(punkt);
    else if (!eintraege.some(e => e.nr === nr)) eintraege.push({ nr, titel: kurz });
  }
  const option = {
    buchstabe, titel: ohneZeichen(titel), ziel: absatz('Sprintziel'), eintraege,
    ausprobieren: punkte('Danach kannst du ausprobieren'), bleibt: absatz('Bleibt liegen'),
  };
  const vorne = `Option ${buchstabe}:`;
  if (!option.titel) fehlt.push(`${vorne} Titel`);
  for (const [schluessel, name] of TEILE) if (!option[schluessel].length) fehlt.push(`${vorne} ${name}`);
  fehlt.push(...unlesbar.map(punkt => `${vorne} Zeile ohne Nummer in "Einträge": ${punkt}`));
  return option;
}

// "\|" ist ein Strich im Text, keine Spaltengrenze.
const zellen = zeile => zeile.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/)
  .map(z => ohneZeichen(z.replaceAll('\\|', '|')));

const SPALTEN = [['nr', 'Nr.'], ['titel', 'Kurztitel'], ['vorschlag', 'Vorschlag'], ['grund', 'Grund']];

// Mehr kennt die feste Form in der Spalte "Vorschlag" nicht.
const VORSCHLAEGE = ['jetzt bauen', 'später', 'verwerfen'];

// Was an einer Zeile fehlt. Eine fehlende Spalte ist schon als Ganzes genannt.
function pruefeZeile(zeile, stellen, fehlt) {
  for (const [schluessel, stelle] of stellen) {
    const name = SPALTEN.find(([s]) => s === schluessel)[1];
    if (stelle >= 0 && !zeile[schluessel]) fehlt.push(`Tabelle: ${zeile.nr}: ${name} fehlt`);
  }
  if (zeile.vorschlag && !VORSCHLAEGE.includes(zeile.vorschlag.toLowerCase())) {
    fehlt.push(`Tabelle: ${zeile.nr}: Vorschlag "${zeile.vorschlag}" ist nicht "jetzt bauen", "später" oder "verwerfen"`);
  }
}

// null: keine Tabelle zu finden.
function leseTabelle(zeilen, fehlt) {
  const [kopf, ...rest] = zeilen.filter(z => z.trim().startsWith('|')).map(zellen);
  if (!kopf) return null;
  const stellen = SPALTEN.map(([schluessel, name]) => {
    const stelle = kopf.indexOf(name);
    if (stelle < 0) fehlt.push(`Tabelle: Spalte ${name}`);
    return [schluessel, stelle];
  });
  const liste = [];
  for (const reihe of rest.filter(r => !r.every(z => /^:?-+:?$/.test(z)))) {
    const zeile = Object.fromEntries(stellen.map(([schluessel, stelle]) => [schluessel, reihe[stelle] ?? '']));
    if (!NUMMER.test(zeile.nr)) fehlt.push(`Tabelle: Zeile ohne gültige Nummer: ${zeile.nr || reihe.join(' ')}`);
    else if (!liste.some(z => z.nr === zeile.nr)) {
      pruefeZeile(zeile, stellen, fehlt);
      liste.push(zeile);
    }
  }
  return liste;
}

// art: 'vorschlag', 'entschieden' oder 'sonst' (kein offener Vorschlag, auch alte Formen).
export function leseSprint(nummer, inhalt) {
  const text = inhalt.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const stand = ohneZeichen(feld(text, 'Stand'));
  const art = /^Vorschlag\b/i.test(stand) ? 'vorschlag' : /^entschieden\b/i.test(stand) ? 'entschieden' : 'sonst';
  const alle = abschnitte(text.split('\n'));
  const fehlt = [];
  const optionen = [];
  for (const { kopf, zeilen } of alle) {
    const [, buchstabe, titel] = OPTION.exec(kopf) ?? [];
    if (buchstabe && !optionen.some(o => o.buchstabe === buchstabe)) optionen.push(leseOption(buchstabe, titel, zeilen, fehlt));
    else if (WIE_OPTION.test(kopf)) fehlt.push(`Überschrift "${kopf.trim()}"`);
  }
  if (!optionen.length) fehlt.push('die Optionen');
  else if (optionen.length < 2) fehlt.push('eine zweite Option');
  const empfehlung = teile(text, 'Empfehlung');
  if (!empfehlung.length) fehlt.push('Empfehlung');
  const offene = alle.find(a => /^##[ \t]+Alle offenen Einträge/.test(a.kopf));
  const tabelle = offene ? leseTabelle(offene.zeilen, fehlt) : null;
  if (!tabelle) fehlt.push('Tabelle der offenen und späteren Einträge');
  // Die Wahl nennt die Zeile "Stand", etwa "entschieden (CEO, Datum): Option A".
  const gewaehlt = art === 'entschieden' ? /\bOption[ \t]+([A-C])\b/.exec(stand)?.[1] ?? null : null;
  return { nummer, art, stand, gewaehlt, optionen, empfehlung, tabelle, fehlt };
}

const ZUSTAENDE = [['offen', 'Offen'], ['spaeter', 'Später'], ['sprint', 'Im Sprint'], ['fertig', 'Fertig'], ['verworfen', 'Verworfen']];

// Vorschlag und Backlog zusammen: die Liste zum Anhaken und die offenen Einträge, die im Vorschlag fehlen.
// Wählbar ist nur, was im Backlog "Offen" oder "Später" ist.
export function planung(sprint, backlog) {
  const zustand = new Map(ZUSTAENDE.flatMap(([art, wort]) => (backlog?.[art] ?? []).map(e => [e.nr, wort])));
  // Was nur in einer Option steht, lässt sich trotzdem an- und abwählen.
  const zeilen = new Map((sprint.tabelle ?? []).map(z => [z.nr, z]));
  for (const e of sprint.optionen.flatMap(o => o.eintraege)) {
    if (!zeilen.has(e.nr)) zeilen.set(e.nr, { ...e, vorschlag: '', grund: '' });
  }
  return {
    zeilen: [...zeilen.values()].map(z => {
      const wort = zustand.get(z.nr)
        ?? (!backlog ? 'Backlog fehlt' : backlog.titel.has(z.nr) ? 'Nicht zugeordnet' : 'nicht im Backlog');
      return { ...z, zustand: wort, waehlbar: wort === 'Offen' || wort === 'Später' };
    }),
    optionen: sprint.optionen,
    fehlen: (backlog?.offen ?? []).filter(e => !zeilen.has(e.nr)).map(({ nr, titel }) => ({ nr, titel })),
  };
}

// Die Auswahl lebt nur im Arbeitsspeicher.
export const leereAuswahl = () => ({ option: null, nummern: new Set() });

// Die Einträge einer Option, die sich anhaken lassen.
export const waehlbare = (plan, buchstabe) => {
  const genannt = new Set(plan.optionen.find(o => o.buchstabe === buchstabe)?.eintraege.map(e => e.nr));
  return plan.zeilen.filter(z => z.waehlbar && genannt.has(z.nr)).map(z => z.nr);
};

export function waehleOption(auswahl, plan, buchstabe) {
  auswahl.option = buchstabe;
  auswahl.nummern = new Set(waehlbare(plan, buchstabe));
}

export function schalte(auswahl, plan, nr) {
  if (!plan.zeilen.some(z => z.nr === nr && z.waehlbar)) return;
  if (!auswahl.nummern.delete(nr)) auswahl.nummern.add(nr);
}

// Was gerade ausgewählt ist, in der Reihenfolge der Liste.
export function gewaehlt({ option, nummern }, plan) {
  const liste = plan.zeilen.filter(z => z.waehlbar && nummern.has(z.nr)).map(z => z.nr);
  const vorgabe = option ? waehlbare(plan, option) : liste;
  return { option, geaendert: liste.length !== vorgabe.length || vorgabe.some(nr => !nummern.has(nr)), nummern: liste };
}

// Ab hier die Pakete-Seite nach Sprints (Paket 047, Entscheidung 014).
// Die Zeile der STAND.md in der Form des Leitstands: "1, Ziel, 6 von 6 Paketen fertig".
const STANDZEILE = /^(\d+),[ \t]*(?:Ziel:[ \t]*)?(.+),[ \t]*\d+ von \d+ Pakete?n? fertig\.?$/;

// Sprint-Nummer zu Ziel: aus jeder Sprint-Datei erst der Abschnitt "Sprintziel", sonst das Ziel der gewählten
// Option. Fehlt beides, hilft die STAND.md für ihren Sprint. Ältere Dateien werden nicht auf die Form geprüft.
export function sprintZiele(dateien, ordner, stand) {
  const vorne = `${ordner}/`;
  const ziele = new Map();
  for (const [pfad, text] of dateien) {
    const nummer = pfad.startsWith(vorne) && DATEI.exec(pfad.slice(vorne.length))?.[1];
    if (!nummer) continue;
    let ziel = absatz(text, 'Sprintziel');
    if (!ziel) {
      const { optionen, gewaehlt } = leseSprint(nummer, text);
      ziel = optionen.find(o => o.buchstabe === gewaehlt)?.ziel;
    }
    if (ziel) ziele.set(Number(nummer), ziel);
  }
  const [, nummer, ziel] = STANDZEILE.exec(ohneZeichen(feld(stand ?? '', 'Sprint'))) ?? [];
  if (nummer && !ziele.has(Number(nummer))) ziele.set(Number(nummer), ziel);
  return ziele;
}

const nachNummer = (a, b) => a.localeCompare(b, 'de', { numeric: true });

// Einträge mit genau denselben Paketen teilen sich eine Gruppe. Pakete ohne Eintrag stehen zuletzt.
function eintragsgruppen(pakete, eintraegeVon, titel) {
  const jeEintrag = new Map();
  const ohne = [];
  for (const paket of pakete) {
    const nummern = eintraegeVon(paket);
    if (!nummern.length) ohne.push(paket);
    for (const nr of nummern) jeEintrag.set(nr, [...(jeEintrag.get(nr) ?? []), paket]);
  }
  const gleiche = new Map();
  for (const nr of [...jeEintrag.keys()].sort(nachNummer)) {
    const liste = jeEintrag.get(nr);
    const stellen = liste.map(paket => pakete.indexOf(paket)).join();
    if (!gleiche.has(stellen)) gleiche.set(stellen, { eintraege: [], pakete: liste });
    gleiche.get(stellen).eintraege.push({ nr, titel: titel(nr) });
  }
  const gruppen = [...gleiche.values()].sort((a, b) => pakete.indexOf(a.pakete[0]) - pakete.indexOf(b.pakete[0]));
  return ohne.length ? [...gruppen, { eintraege: [], pakete: ohne }] : gruppen;
}

// Was zu einem Sprint gehört, sagen die Pakete. Höchste Nummer zuerst, "ohne Sprint" (null) zuletzt.
// Paket und Eintrag gehören in beide Richtungen zusammen, wie auf der Backlog-Seite.
export function sprintGruppen(pakete, backlog) {
  const zuordnung = [...(backlog?.zuordnung ?? [])];
  const eintraegeVon = paket => [...new Set([...paket.herkunft.map(h => h.nr),
    ...zuordnung.filter(([, genannt]) => genannt.includes(paket.nr)).map(([nr]) => nr)])];
  const titel = nr => backlog?.titel.get(nr)
    ?? (backlog ? '(im Backlog nicht gefunden)' : '(Titel unbekannt, das Backlog fehlt)');
  const sprints = new Map();
  for (const paket of pakete) sprints.set(paket.sprint, [...(sprints.get(paket.sprint) ?? []), paket]);
  return [...sprints].sort(([a], [b]) => (b ?? -1) - (a ?? -1)).map(([nummer, liste]) => ({
    nummer, anzahl: liste.length, fertig: liste.filter(p => p.fertig).length,
    unvollstaendig: liste.filter(p => p.fehlt.length).length,
    gruppen: eintragsgruppen(liste, eintraegeVon, titel),
  }));
}
