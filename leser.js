// Leser: reine Funktionen. Text hinein, Angaben und Hinweise heraus.
const zellen = zeile => zeile.trim().replace(/^\||\|$/g, '').split('|').map(z => z.trim().replace(/^`|`$/g, ''));

export function leseProjektliste(text) {
  const zeilen = text.split(/\r?\n/).filter(z => z.trim().startsWith('|')).map(zellen);
  const [kopf = [], ...rest] = zeilen;
  const name = kopf.indexOf('Name');
  const ordner = kopf.indexOf('Ordner in SV-Stand');
  const repo = kopf.indexOf('Repo bei GitHub');
  const pfad = kopf.indexOf('Ordner auf dem PC');
  const adresse = kopf.indexOf('Adresse');
  const erreichbar = kopf.indexOf('Erreichbar');
  if (name < 0 || ordner < 0) return [];
  return rest
    .filter(z => z[name] && z[ordner] && !/^:?-+:?$/.test(z[name]))
    .map(z => ({ name: z[name], ordner: z[ordner], repo: z[repo] ?? '', pfad: z[pfad] ?? '',
      adresse: z[adresse] ?? '', erreichbar: z[erreichbar] ?? '' }));
}

export function standDatum(text) {
  const treffer = /\*\*Stand vom:\*\*\s*(\d{4})-(\d{2})-(\d{2})/.exec(text);
  return treffer ? `${treffer[3]}.${treffer[2]}.${treffer[1]}` : null;
}

// Sind die Daten im Lager erfunden? Das sagt dieser Satz am Zeilenanfang der Projektliste (B-037).
// Fällt er mit den echten Daten weg, verschwindet der Hinweis, ohne neue Version der App.
export const sindBeispieldaten = text => /^Alle Angaben hier sind erfunden\./m.test(text);

// kopie.json aus dem Kopierauftrag: Zeit des liegenden Stands und, wenn er nicht kopiert wurde, der Grund.
export function leseKopie(text) {
  try {
    const { stand, ergebnis } = JSON.parse(text);
    if (typeof ergebnis.ok !== 'boolean') throw new Error();
    const zeit = typeof stand === 'string' && !Number.isNaN(Date.parse(stand)) ? stand : null;
    const grund = ergebnis.ok ? '' : String(ergebnis.grund || 'Nicht kopiert, ohne Angabe eines Grunds.');
    return { zeit, grund };
  } catch {
    return { zeit: null, grund: 'Die Angabe zur Kopie (kopie.json) ist unlesbar.' };
  }
}

const TAG = 24 * 60 * 60 * 1000;

// Eine Woche Abstand plus zwei Tage Reserve (Entscheidung 003). Darüber: die ganzen Tage, sonst null.
export function tageOhneLebenszeichen(text, jetzt = new Date()) {
  try {
    const { lebenszeichen } = JSON.parse(text);
    const alter = typeof lebenszeichen === 'string' ? jetzt - Date.parse(lebenszeichen) : NaN;
    return alter > 9 * TAG ? Math.floor(alter / TAG) : null;
  } catch {
    return null;
  }
}

// Die Kopie ist lesbar, sagt aber nicht, wann der Kopierauftrag zuletzt lief (B-054). Eine unlesbare kopie.json
// meldet schon leseKopie, eine fehlende die App beim Projekt.
export function ohneLebenszeichen(text) {
  try {
    const { lebenszeichen, ergebnis } = JSON.parse(text);
    return typeof ergebnis.ok === 'boolean' && (typeof lebenszeichen !== 'string' || Number.isNaN(Date.parse(lebenszeichen)));
  } catch {
    return false;
  }
}

// Die Seite des Kopierauftrags bei GitHub. Die Projektliste ist fremder Text: nur "Konto/Repo" wird zum Link.
// null: keine Angabe, also kein Knopf. gueltig false: nicht diese Form, die App sagt es und verlinkt nichts.
export function auftragsLink(repo) {
  if (!repo) return null;
  const treffer = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/([A-Za-z0-9._-]{1,100})$/.exec(repo);
  if (!treffer || treffer[1] === '.' || treffer[1] === '..') return { gueltig: false };
  const adresse = `https://github.com/${repo}/actions/workflows/kopieren.yml`;
  return { gueltig: true, adresse, server: new URL(adresse).hostname };
}

const zwei = zahl => String(zahl).padStart(2, '0');
const tag = d => `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`;

function zeitpunkt(zeit, jetzt) {
  const d = new Date(zeit);
  const wann = tag(d) === tag(jetzt) ? 'heute' : `am ${tag(d)}`;
  return `${wann}, ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

export const kopierzeit = (zeit, jetzt = new Date()) => `Kopiert ${zeitpunkt(zeit, jetzt)}`;

// Die Meldung vom eigenen Zweig (Entscheidung 011) gilt, solange keine neuere Kopie und kein neueres Lebenszeichen
// kam. Fehlt dessen Zeit oder ist sie unlesbar, gilt sie auch. null: keine Warnung.
export function gescheitertSeit(meldung, text) {
  const gemeldet = Date.parse(meldung);
  if (Number.isNaN(gemeldet)) return null;
  let zuletzt = NaN;
  try {
    const { lebenszeichen } = JSON.parse(text);
    if (typeof lebenszeichen === 'string') zuletzt = Date.parse(lebenszeichen);
  } catch { /* bleibt unbekannt */ }
  return gemeldet <= zuletzt ? null : meldung;
}

export const warnungGescheitert = (zeit, jetzt = new Date()) =>
  `Kopieren gescheitert, ${zeitpunkt(zeit, jetzt)}. Der Stand kann veraltet sein.`;

// Ab hier die Angaben der Startseite, nach der Form, die der Leitstand für STAND.md vorgibt.
export const feld = (text, name) => new RegExp(String.raw`^\*\*${name}:\*\*[ \t]*(.*)$`, 'm').exec(text)?.[1].trim() ?? '';

// Gelb: der CEO ist dran. Grün: die KI. Weiß: pausiert. Alles andere bleibt ausdrücklich unbekannt.
export function signal(text) {
  const wert = ohneZeichen(feld(text, 'Wartet auf'));
  if (wert.includes('|')) return 'unbekannt'; // noch die Auswahl aus der Vorlage
  if (/^CEO\b/i.test(wert)) return 'gelb';
  if (/^KI\b/i.test(wert)) return 'gruen';
  if (/^(?:niemand|pausiert)\b/i.test(wert)) return 'weiss';
  return 'unbekannt';
}

// Die Zeilen unter "## Titel" bis zur nächsten Überschrift.
export function zeilenUnter(text, titel) {
  const zeilen = text.split(/\r?\n/);
  const start = zeilen.findIndex(z => /^##[ \t]/.test(z) && z.slice(2).trim() === titel);
  if (start < 0) return [];
  const rest = zeilen.slice(start + 1);
  const ende = rest.findIndex(z => /^##?[ \t]/.test(z));
  return ende < 0 ? rest : rest.slice(0, ende);
}

// "[Text](Ziel)" wird zu "Text". Ohne regulären Ausdruck: Der braucht bei Zehntausenden Klammern Sekunden (B-112).
function ohneLinks(text) {
  let ergebnis = '';
  let kopiert = 0;
  let auf = text.indexOf('[');
  while (auf >= 0) {
    const zu = text.indexOf(']', auf + 1);
    if (zu < 0) break;
    let weiter = zu + 1;
    if (text[weiter] === '(') {
      const ende = text.indexOf(')', weiter);
      if (ende < 0) break;
      ergebnis += text.slice(kopiert, auf) + text.slice(auf + 1, zu);
      kopiert = weiter = ende + 1;
    }
    auf = text.indexOf('[', weiter);
  }
  return ergebnis + text.slice(kopiert);
}
// Lange Lücken werden zu einem Leerzeichen: Spätere Muster probieren sonst jede Stelle darin durch (B-112).
export const ohneZeichen = text => ohneLinks(text).replace(/\*\*|`/g, '').replace(/\s{2,}/g, ' ').trim();

export function absatz(text, titel) {
  const zeilen = zeilenUnter(text, titel).map(z => z.trim());
  const start = zeilen.findIndex(Boolean);
  if (start < 0) return '';
  const ende = zeilen.indexOf('', start);
  return ohneZeichen(zeilen.slice(start, ende < 0 ? undefined : ende).join(' '));
}

// "nichts", "noch nichts Neues", "keine", ein Strich. Mit "außer", "aber" und Verwandten ist es doch etwas (B-060).
const NICHTS = /^(?:(?:noch|derzeit|aktuell|zurzeit|momentan) +)?(?:nichts|keine[sr]?)(?: +(?:offen(?:e[n]?)?|neues|weiteres|mehr|wichtiges|dringendes|punkte|fragen|auszuprobieren|zu (?:tun|entscheiden|prüfen|testen|klicken)))*(?=$|[.,;:!]| *\()/i;
// Mit Satzzeichen dahinter bleibt es nur bei einem kurzen Zusatz "nichts" (B-063): höchstens drei Wörter, eine Klammer
// zählt nicht mit. Ohne Satzzeichen ("nichts bis zum Release-Tor") zählt der Rest nicht als Zusatz.
// Eine Nummer ("B-001", "Tor 1") ist eine Aufforderung, auch ohne "bitte" (B-137).
const ZUSATZ_WOERTER = 3;
function nurNichts(wert) {
  const nichts = NICHTS.exec(wert);
  if (!nichts || /(?:außer|\baber\b|\bbis auf\b|\bnur\b|\bbitte\b)/i.test(wert)) return false;
  const zusatz = wert.slice(nichts[0].length).replace(/\([^()]*\)/g, ' ');
  if (/\bB-\d|\bTor +\d/.test(zusatz)) return false;
  return !/^[.,;:!]/.test(zusatz) || (zusatz.match(/[\p{L}\p{N}]\S*/gu)?.length ?? 0) <= ZUSATZ_WOERTER;
}
const zaehlt = wert => wert !== '' && !/^[-–—]+$/.test(wert) && !nurNichts(wert);
const PUNKT = /^([ \t]*)([-*+]|\d+[.)])(?:[ \t]+(.*))?$/;

// Andere Gruppen aus der Vorlage und den Projekten. Was dort steht, zählt nicht und fehlt auch nicht.
// Nur mit Doppelpunkt ist es eine Gruppe, sonst ein Punkt, der so anfängt (B-063): am Zeilenende oder direkt nach dem Namen.
const ANDERE = new RegExp(String.raw`^(?:getroffene|vorschläge|selbst +klicken|sonstiges)(?!\p{L}).*:$`
  + String.raw`|^(?:getroffene(?: +annahmen)?|vorschläge(?: +für +\p{L}+ +\p{L}+)?|selbst +klicken|sonstiges)(?: *\([^()]*\))? *:`, 'iu');
// "Selbst:" ohne "klicken" ist nur ohne Text dahinter eine Gruppe. Sonst wird die Zeile gezeigt (B-137).
const SELBST = /^selbst(?: *\([^()]*\))? *:(.*)$/i;
const andereGruppe = inhalt => ANDERE.test(inhalt) || (SELBST.test(inhalt) && !zaehlt(SELBST.exec(inhalt)[1].trim()));

// Die Punkte unter "Ausprobieren:" und "Entscheiden:", je mit Unterpunkten. null heißt: Die Gruppe fehlt.
// "sonst": was sich keiner Gruppe zuordnen lässt. Es wird gezeigt, damit nichts unbemerkt verschwindet.
export function gruppen(text) {
  const gefunden = { ausprobieren: null, entscheiden: null, sonst: [] };
  let name = null; // die laufende Gruppe
  let andere = false; // in einer bekannten anderen Gruppe
  let stil = null; // Punkte 'flach' (ohne Einrückung) oder 'tief'
  let ohneEinzug = false; // der Stand schreibt Punkte ohne Einrückung, auch in anderen Gruppen
  let oben = null; // Einzug der Gruppen
  let unten = null; // Einzug der Punkte in der Gruppe, tiefere gehören zum Punkt darüber
  let punkt = null; // nimmt Unterpunkte und Folgezeilen auf
  const nimm = wert => {
    const haken = /^\[([ xX])\][ \t]*/.exec(wert);
    const inhalt = haken ? wert.slice(haken[0].length) : wert;
    punkt = haken?.[1].trim() || !zaehlt(inhalt) ? null : { text: inhalt, unter: [] };
    if (punkt) gefunden[name].push(punkt);
  };
  for (const zeile of zeilenUnter(text, 'Für den CEO')) {
    const treffer = PUNKT.exec(zeile);
    if (!treffer) {
      const weiter = ohneZeichen(zeile);
      if (!weiter || !/^[ \t]/.test(zeile) || andere) continue;
      if (!punkt) gefunden.sonst.push(weiter);
      else if (punkt.unter.length) punkt.unter[punkt.unter.length - 1] += ` ${weiter}`;
      else punkt.text += ` ${weiter}`;
      continue;
    }
    const einzug = treffer[1].length;
    const inhalt = ohneZeichen(treffer[3] ?? '');
    oben ??= einzug;
    if (einzug <= oben) {
      const kopf = /^(ausprobieren|entscheiden)\b[^:]*:(.*)$/i.exec(inhalt);
      if (kopf) {
        name = kopf[1].toLowerCase();
        gefunden[name] ??= [];
        andere = false;
        unten = null;
        punkt = null;
        stil = kopf[2].trim() ? 'tief' : null;
        if (stil) nimm(kopf[2].trim());
      } else if (andereGruppe(inhalt)) {
        andere = true;
        name = null;
        punkt = null;
      } else if (name && stil !== 'tief') {
        stil = 'flach'; // Punkte ohne Einrückung, auch mit Doppelpunkt am Ende
        ohneEinzug = true;
        nimm(inhalt);
      } else if (!(andere && ohneEinzug) || /^selbst(?!\p{L}).*:/iu.test(inhalt)) {
        andere = false;
        name = null;
        punkt = null;
        if (inhalt) gefunden.sonst.push(inhalt);
      }
    } else if (andere) {
      continue;
    } else if (!name) {
      if (inhalt) gefunden.sonst.push(inhalt);
    } else if (stil === 'flach') {
      if (punkt && inhalt) punkt.unter.push(inhalt);
    } else {
      stil = 'tief';
      unten ??= einzug;
      if (einzug <= unten) nimm(inhalt);
      else if (punkt && inhalt) punkt.unter.push(inhalt);
    }
  }
  return gefunden;
}

// Ein ganzer Abschnitt als Absätze ('p'), Listenpunkte ('ul', 'ol') und Tabellen ('tabelle', B-142).
export const teile = (text, titel) => teileAus(zeilenUnter(text, titel));

// Die Zeile unter dem Tabellenkopf, mit oder ohne Striche am Rand. Mindestens ein "|" muss dabei sein.
const istTrennzeile = zeile => zeile.includes('|') && zeile.trim().replace(/^\||\|$/g, '').split('|')
  .every(z => /^[ \t]*:?-+:?[ \t]*$/.test(z));
const reihe = zeile => spalten(zeile.trim()).map(ohneZeichen);
// Ein Listenpunkt oder eine Überschrift beendet die Tabelle, auch mit "|" darin (B-146). Folgt direkt ein "|", ist es
// eine erste Zelle wie "- | x" in einer Tabelle ohne Randstriche.
const NEUER_BLOCK = /^(?:[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?![ \t|])|#+[ \t])/;

function teileAus(zeilen) {
  const liste = [];
  let offen = null; // nimmt Folgezeilen auf
  let tabelle = null; // nimmt weitere Zeilen auf
  for (let i = 0; i < zeilen.length; i++) {
    const zeile = zeilen[i];
    if (tabelle && zeile.includes('|') && !NEUER_BLOCK.test(zeile)) {
      if (!istTrennzeile(zeile)) tabelle.zeilen.push(reihe(zeile));
      continue;
    }
    tabelle = null;
    const mitKopf = zeile.includes('|') && istTrennzeile(zeilen[i + 1] ?? '');
    if (mitKopf || zeile.trim().startsWith('|')) {
      tabelle = { art: 'tabelle', kopf: mitKopf ? reihe(zeile) : [], zeilen: mitKopf || istTrennzeile(zeile) ? [] : [reihe(zeile)] };
      liste.push(tabelle);
      offen = null;
      if (mitKopf) i++;
      continue;
    }
    const treffer = PUNKT.exec(zeile);
    const inhalt = ohneZeichen(treffer ? treffer[3] ?? '' : zeile.replace(/^#+[ \t]+/, ''));
    if (!inhalt) offen = null;
    else if (!treffer && offen) offen.text += ` ${inhalt}`;
    else {
      offen = { art: !treffer ? 'p' : /\d/.test(treffer[2]) ? 'ol' : 'ul', text: inhalt };
      liste.push(offen);
    }
  }
  // Ein Kopf ohne Zeilen darunter ist selbst der Inhalt. Sonst ginge er verloren.
  return liste.map(t => (t.art === 'tabelle' && !t.zeilen.length ? { ...t, kopf: [], zeilen: t.kopf.length ? [t.kopf] : [] } : t));
}

// Der Satz der Startseite: der erste Text, sonst die erste Zeile einer Tabelle.
const erstes = stuecke => stuecke.find(s => s.art !== 'tabelle')?.text ?? stuecke[0]?.zeilen[0]?.filter(Boolean).join(', ') ?? '';

export function punkte(text) {
  const { ausprobieren, entscheiden } = gruppen(text);
  return { ausprobieren: ausprobieren?.length ?? null, entscheiden: entscheiden?.length ?? null };
}

// "Offen und Risiken" als Liste. null heißt: Der Abschnitt fehlt.
export function risiken(text) {
  if (!text.split(/\r?\n/).some(z => /^##[ \t]+Offen und Risiken[ \t]*$/.test(z))) return null;
  const liste = [];
  for (const zeile of zeilenUnter(text, 'Offen und Risiken')) {
    const treffer = PUNKT.exec(zeile);
    const inhalt = ohneZeichen(treffer ? treffer[3] ?? '' : zeile);
    if (!inhalt) continue;
    if (!treffer && /^[ \t]/.test(zeile) && liste.length) liste[liste.length - 1] += ` ${inhalt}`;
    else liste.push(inhalt);
  }
  return liste.filter(zaehlt);
}

// Backlog nach der Entscheidungs-Spalte. Jede Zeile der Tabelle zählt; was nicht passt, steht in "sonst" und fehlt nicht.
// "zugeteilt": Paket oder "erledigt". Was davon fertig ist, sagen erst die Pakete (ordneBacklog).
const GRUPPEN = [
  ['offen', /^offen$/i],
  ['spaeter', /^später$/i],
  ['verworfen', /^verworfen$/i],
  ['zugeteilt', /^Paket +\d{3}(?:(?: *,| +und) *(?:Paket +)?\d{3})*$/i],
];
// Ohne eigenes Paket umgesetzt. Der Leitstand verlangt das Datum, ältere Backlogs haben das Wort auch allein.
const ERLEDIGT = /^erledigt(?: *\([^()]*\d{4}-\d{2}-\d{2}[^()]*\))?$/i;

// Nur diese Formen kennt die App. Alles andere, etwa "Prüfer, Architekt", bleibt im Wortlaut.
const BEKANNT = /^(CEO|Prüfer)(?:, *(?:Paket|Sprint|Runde|Bestandsprüfung|Auflage)(?![\p{L}])[^,()]*)*(?: *\([^()]*\))?$/u;
export function herkunft(wert) {
  const wer = BEKANNT.exec(wert)?.[1];
  return !wer ? wert : wer === 'CEO' ? 'von dir' : 'vom Prüfer';
}
// Der fette Kurztitel, sonst der erste Satz. Sein Ende wie auf der Startseite, also nicht bei "z.B." (B-077).
function kurztitel(zelle) {
  const fett = /^\*\*(.+?)\*\*\s*(.*)$/.exec(zelle);
  const ganz = ohneZeichen(fett ? fett[1] : zelle);
  const satz = fett ? ganz : ersterSatz(ganz);
  return { titel: satz.replace(/\.$/, ''), rest: fett ? ohneZeichen(fett[2]) : ganz.slice(satz.length).replace(/^\./, '').trim() };
}

const TRENNZEILE = /^\|(?:[ \t]*:?-+:?[ \t]*\|)+$/;
// "\|" ist ein Strich im Text, keine Spaltengrenze.
// Beginnt eine Zeile mit einer Nummer, auch als Überschrift, Zitat, Punkt oder Kästchen, darf sie nicht fehlen (B-075).
// Eine Reihe Sternchen passt nur an einer Stelle: als Aufzählungspunkt nur ganz und nur, wenn danach weder Zeichen noch
// Nummer folgen. Sonst probiert das Muster jede Aufteilung durch (B-138).
const NUMMER = /^(?:(?:#|>|[-+|]|\*+(?![*_`~(B]|\[(?![ xX]?\]))|\d+[.)]|\[[ xX]?\])[ \t]*)*[*_`~[(]*B-\d/;
const spalten = zeile => zeile.replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(z => z.replaceAll('\\|', '|').trim());

export function leseBacklog(text) {
  // "sonst": Text, so wie er dasteht. Eine erkannte Zeile bringt Beschreibung und Priorität mit ({ text, rest, prio }).
  // "titel": Nummer zu Titel, aus allen Gruppen. Daraus holt die Paketseite den Titel eines Eintrags.
  const backlog = { offen: [], spaeter: [], zugeteilt: [], verworfen: [], sonst: [], titel: new Map(), ohneTabelle: true };
  const zeilen = text.split(/\r?\n/).map(z => z.trim());
  let kopf = null; // Stellen der Spalten in der laufenden Tabelle
  let inEintraegen = false;
  zeilen.forEach((zeile, i) => {
    if (zeile.startsWith('|')) {
      if (TRENNZEILE.test(zeile)) return;
      const zellen = spalten(zeile);
      if (TRENNZEILE.test(zeilen[i + 1] ?? '') && !NUMMER.test(zeile)) {
        const stelle = anfang => zellen.findIndex(z => ohneZeichen(z).toLowerCase().startsWith(anfang));
        kopf = { zahl: zellen.length, nr: stelle('nr'), text: stelle('beschreibung'), prio: stelle('priorität'), wahl: stelle('entscheidung'),
          von: stelle('herkunft') };
        if (kopf.nr >= 0 && kopf.text >= 0 && kopf.wahl >= 0) backlog.ohneTabelle = false;
        else kopf = null;
        return;
      }
      const roh = ohneZeichen(zellen.filter(Boolean).join(' · '));
      if (zellen.length !== kopf?.zahl) return void backlog.sonst.push(roh);
      const nr = ohneZeichen(zellen[kopf.nr]);
      const { titel, rest } = kurztitel(zellen[kopf.text]);
      if (!/^B-\d+$/.test(nr) || !titel) return void backlog.sonst.push(roh);
      backlog.titel.set(nr, titel);
      const wahl = ohneZeichen(zellen[kopf.wahl]);
      // Ein Zusatz in Klammern ändert die Entscheidung nicht.
      const erledigt = ERLEDIGT.test(wahl);
      const gruppe = erledigt ? 'zugeteilt' : GRUPPEN.find(([, muster]) => muster.test(wahl.replace(/\s*\([^()]*\)$/, '')))?.[0];
      const prio = ohneZeichen(zellen[kopf.prio] ?? '');
      if (!gruppe) return void backlog.sonst.push({ text: `${nr} · ${titel} (Entscheidung: ${wahl || 'leer'})`, rest, prio });
      const angaben = { nr, titel, rest, prio,
        herkunft: herkunft(ohneZeichen(zellen[kopf.von] ?? '')) };
      // Ohne Paketnummern heißt: erledigt. Ein Zusatz in Klammern zählt nicht als Nummer.
      if (gruppe === 'zugeteilt') {
        Object.assign(angaben, { wahl, pakete: erledigt ? [] : wahl.replace(/\s*\([^()]*\)$/, '').match(/\d{3}/g) });
      }
      backlog[gruppe].push(angaben);
    } else if (NUMMER.test(zeile)) {
      backlog.sonst.push(ohneZeichen(zeile.replace(/^(?:(?:#+|>|[-*+]|\d+[.)]|\[[ xX]?\])[ \t]+)+/, '')));
    } else if (/^##?[ \t]/.test(zeile)) {
      inEintraegen = /^##[ \t]+Einträge/.test(zeile);
      kopf = null;
    } else if (zeile && !zeile.startsWith('#') && inEintraegen) {
      backlog.sonst.push(ohneZeichen(zeile.replace(/^(?:[-*+]|\d+[.)])[ \t]+/, '')));
    }
  });
  backlog.anzahl = [...GRUPPEN.map(([name]) => name), 'sonst'].reduce((summe, name) => summe + backlog[name].length, 0);
  return backlog;
}

const RANG = ['hoch', 'mittel', 'niedrig'];
const rang = ({ prio }) => (RANG.indexOf(prio.toLowerCase()) + 1) || RANG.length + 1;

// Die fünf Zustände (Entscheidung 013). Zu einem Eintrag gehören die Pakete aus seiner Entscheidung und alle,
// die ihn in ihrer Zeile "Backlog" nennen. Fehlt eine Datei aus der Entscheidung, ist er nicht zugeordnet.
export function ordneBacklog({ zugeteilt, offen, sonst, ...backlog }, pakete) {
  const ergebnis = { ...backlog, offen: [...offen].sort((a, b) => rang(a) - rang(b)), sprint: [], fertig: [], sonst: [...sonst],
    // Eintragsnummer zu den Paketen aus seiner Entscheidung, für die Pakete-Seite (Paket 047).
    zuordnung: new Map(zugeteilt.map(({ nr, pakete: genannt }) => [nr, genannt])) };
  for (const { wahl, pakete: genannt, ...eintrag } of zugeteilt) {
    if (!genannt.length) {
      ergebnis.fertig.push({ ...eintrag, zusatz: 'erledigt' });
      continue;
    }
    const fehlen = genannt.filter(nr => !pakete.some(p => p.nr === nr));
    if (fehlen.length) {
      const text = `${eintrag.nr} · ${eintrag.titel} (Entscheidung: ${wahl}; Datei zu Paket ${fehlen.join(', ')} fehlt)`;
      ergebnis.sonst.push({ text, rest: eintrag.rest, prio: eintrag.prio });
      continue;
    }
    const zugehoerig = pakete.filter(p => genannt.includes(p.nr) || p.herkunft.some(h => h.nr === eintrag.nr));
    const unfertig = zugehoerig.filter(p => !p.fertig);
    if (unfertig.length) ergebnis.sprint.push({ ...eintrag, pakete: unfertig.map(({ nr, stand }) => ({ nr, stand })) });
    else ergebnis.fertig.push({ ...eintrag, zusatz: `Paket ${[...new Set(zugehoerig.map(p => p.nr))].join(', ')}` });
  }
  return ergebnis;
}

// Ab hier die Pakete (Paket 019). Aus dem Lager zählen nur Dateien mit dreistelliger Nummer.
const PAKETDATEI = /^(\d{3})-.*\.md$/;
const PLATZHALTER = /^<(?:Titel|ein |B-Nummern)/;

// Kopf vor der ersten Zwischenüberschrift und die Abschnitte ab "##". In Codeblöcken zählt keine Überschrift.
function zerlege(text) {
  const kopf = [];
  const abschnitte = [];
  let code = false;
  for (const zeile of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (/^[ \t]*```/.test(zeile)) code = !code;
    const titel = !code && /^##[ \t]+(.*)$/.exec(zeile);
    if (titel) abschnitte.push({ titel: titel[1].trim(), zeilen: [] });
    else (abschnitte.at(-1)?.zeilen ?? kopf).push(zeile);
  }
  return { kopf, unter: anfang => abschnitte.filter(a => a.titel.startsWith(anfang)).flatMap(a => a.zeilen) };
}

// Eine Angabe im Kopf, mit eingerückten Folgezeilen. Ein Platzhalter aus der Vorlage zählt nicht.
function kopfwert(kopf, name) {
  const muster = new RegExp(String.raw`^(?:\*\*)?${name}:(?:\*\*)?(?:[ \t]+(.*))?$`);
  const start = kopf.findIndex(z => muster.test(z));
  if (start < 0) return '';
  let wert = muster.exec(kopf[start])[1] ?? '';
  for (let i = start + 1; /^[ \t]+\S/.test(kopf[i] ?? ''); i++) wert += ` ${kopf[i].trim()}`;
  wert = ohneZeichen(wert);
  return PLATZHALTER.test(wert) ? '' : wert;
}

// Kästchen mit ihren Folgezeilen. "offen: null" ist Text ohne Kästchen, er wird trotzdem gezeigt.
function kriterien(zeilen) {
  const liste = [];
  let offen = null;
  for (const zeile of zeilen) {
    const haken = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[([ xX])\](.*)$/.exec(zeile);
    const inhalt = ohneZeichen(haken ? haken[2] : zeile.replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/, ''));
    if (haken) {
      offen = inhalt ? { offen: haken[1] === ' ', text: inhalt } : null;
      if (offen) liste.push(offen);
    } else if (!inhalt) continue;
    else if (offen && /^[ \t]/.test(zeile)) offen.text += ` ${inhalt}`;
    else {
      offen = { offen: null, text: inhalt };
      liste.push(offen);
    }
  }
  return liste;
}

// Die Zeile mit dem Ergebnis: "Runde 2 …: zurück", auch "Abschluss", "Nachtrag" oder "Prüfung" (B-080).
// Zwei Muster nacheinander: Eines mit ".*" dazwischen braucht bei sehr vielen "Prüfung:" zu lange (B-138).
const ANLASS = /\b(?:Runde \d+|Abschluss|Nachtrag|Prüfung)\b/;
const URTEIL = /:[ \t]*(?:[Ff]ertig|[Zz]urück)\b(?![ \t]*\|)/;
function istErgebnis(zeile) {
  const anlass = ANLASS.exec(zeile);
  return !!anlass && URTEIL.test(zeile.slice(anlass.index + anlass[0].length));
}
// Steht so etwas direkt nach einem leeren "Fazit:", gibt es kein Fazit (B-140).
const KEIN_FAZIT = /^(?:(?:Mängel|Selbst geprüft)\b.*:$|(?:Muss|Sollte|Kann)(?:-Mängel)?(?: *\([^()]*\))? *:)/;

// Je Prüfrunde die Zeile mit dem Ergebnis und das Fazit, in der Reihenfolge der Datei.
function runden(zeilen) {
  const liste = [];
  let zwischen = ''; // letzte "###"-Überschrift
  let fazit = null; // die Runde, deren Fazit gerade weiterläuft
  for (const zeile of zeilen) {
    const inhalt = ohneZeichen(zeile);
    const ueber = /^###+[ \t]+(.*)$/.exec(zeile);
    const beginn = /^Fazit:[ \t]*(.*)$/.exec(inhalt);
    // "**2. Prüfung: Fertig**" sieht ohne die Sterne wie ein Listenpunkt aus, ist aber keiner.
    if (ueber) {
      fazit = null;
      zwischen = ohneZeichen(ueber[1]);
    } else if (!inhalt) {
      // Steht der Text erst nach einer Leerzeile hinter "Fazit:", wird noch auf ihn gewartet (B-080).
      if (fazit?.fazit) fazit = null;
    } else if (!beginn && !PUNKT.test(zeile) && istErgebnis(inhalt)) {
      liste.push({ kopf: inhalt, fazit: '' });
      fazit = null;
    } else if (/^(?:[-*+]|\d+[.)])[ \t]|^\|/.test(inhalt) || (fazit && !fazit.fazit && KEIN_FAZIT.test(inhalt))) {
      fazit = null;
    } else if (beginn) {
      if (beginn[1].startsWith('<')) continue;
      if (!liste.length || liste.at(-1).fazit) liste.push({ kopf: zwischen, fazit: '' });
      fazit = liste.at(-1);
      fazit.fazit = beginn[1];
    } else if (fazit) fazit.fazit = `${fazit.fazit} ${inhalt}`.trim();
  }
  return liste;
}

export function lesePaket(datei, text) {
  const { kopf, unter } = zerlege(text);
  const ueberschrift = kopf.map(z => /^#[ \t]+(?:Paket[ \t]+(?:\d+|NNN)[ \t]*[:–-]?)?(.*)$/.exec(z)).find(Boolean);
  const roh = ohneZeichen(ueberschrift?.[1] ?? '');
  const titel = PLATZHALTER.test(roh) ? '' : roh;
  const nutzen = kopfwert(kopf, 'Nutzen');
  const standRoh = kopfwert(kopf, 'Stand');
  const stand = standRoh.includes('|') ? '' : standRoh;
  // Zum Sprint zählt nur die Zahl am Anfang, Zusätze dahinter nicht (Entscheidung 014).
  const sprint = /^\d+/.exec(kopfwert(kopf, 'Sprint'))?.[0];
  const fertig = /^fertig\b/i.test(stand);
  const backlog = kopfwert(kopf, 'Backlog');
  const herkunft = [...backlog.matchAll(/(B-\d+)(?:[ \t]*\(([^()]*)\))?/g)].map(([, nr, zusatz = '']) => ({ nr, zusatz }));
  // Steht außer Nummern noch etwas da ("bis", ein Satz), wird die Angabe zusätzlich im Wortlaut gezeigt.
  const rest = backlog.replace(/B-\d+(?:[ \t]*\([^()]*\))?/g, '').replace(/[,;.\s]|\bund\b/g, '');
  const herkunftText = rest && !/^keine\b/i.test(backlog) ? backlog : '';
  const liste = kriterien(unter('Akzeptanzkriterien'));
  const pruefung = unter('Prüfung');
  const geprueft = runden(pruefung);
  // Passt die Prüfung in keine Runde, wird der Abschnitt gezeigt, wie er ist. Die leere Vorlage zählt nicht.
  const pruefText = geprueft.length ? [] : teileAus(pruefung.filter(z => !/JJJJ|<ein |<Mangel/.test(z)));
  const fehlt = [
    ['Titel', titel], ['Nutzen', nutzen], ['Stand', stand], ['Backlog', backlog],
    ['Akzeptanzkriterien', liste.some(k => k.offen !== null)],
    ['Prüfung', !fertig || geprueft.length || pruefText.length],
  ].filter(([, wert]) => !wert).map(([name]) => name);
  return {
    nr: PAKETDATEI.exec(datei)[1], sprint: sprint === undefined ? null : Number(sprint), titel, nutzen, stand, fertig, ziel: teileAus(unter('Ziel')), kriterien: liste,
    selbst: teileAus(unter('Was du selbst tust')), runden: geprueft, pruefText, herkunft, herkunftText, fehlt, text,
  };
}

function pakete(dateien, ordner) {
  const vorne = `${ordner}/`;
  return [...dateien.keys()]
    .filter(pfad => pfad.startsWith(vorne) && PAKETDATEI.test(pfad.slice(vorne.length)) && !pfad.slice(vorne.length).includes('/'))
    .sort()
    .map(pfad => lesePaket(pfad.slice(vorne.length), dateien.get(pfad)));
}

// Was die Leitstand-Form verlangt und in diesem Stand nicht zu finden ist.
export function fehlendes(text) {
  const gruppe = gruppen(text);
  return [
    ['Stand vom', standDatum(text)],
    ['Wartet auf', feld(text, 'Wartet auf')],
    ['Wo wir stehen', absatz(text, 'Wo wir stehen')],
    ['Nächster Schritt', absatz(text, 'Nächster Schritt')],
    ['Ausprobieren', gruppe.ausprobieren],
    ['Entscheiden', gruppe.entscheiden],
    ['Offen und Risiken', risiken(text)],
  ].filter(([, wert]) => !wert).map(([name]) => name);
}

// projekte.md ist fremder Text: Jeder Lieferschlüssel kann sie ändern. Deshalb gilt nur genau ein Ordner direkt
// unter der Wurzel, ohne Umlaute, Leerzeichen und Punkte (Entscheidung 010). Sonst gibt es keinen Link.
export const ORDNER_WURZEL = 'E:\\Software_Projekte';
const ORDNER = /^E:\\Software_Projekte\\(?=[^\\]{1,30}$)[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+){0,2}$/;
export const istOrdner = pfad => typeof pfad === 'string' && ORDNER.test(pfad);

// Die zwei erlaubten Formen der Adresse für "Öffnen" (Entscheidung 010, Abschnitt 1).
const HTTPS = /^https:\/\/(?!.*xn--)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?:\/[A-Za-z0-9._~\/-]*)?$/;
const LOKAL = /^http:\/\/localhost(?::([1-9]\d{3,4}))?(?:\/[A-Za-z0-9._~\/-]*)?$/;

// Der Router des CEO. Andere Namen, die ins Heimnetz zeigen, erkennt die App nicht (Entscheidung 010).
const ROUTER = /(^|\.)fritz\.box$/;

// Gegenprobe: Der Browser darf an der Adresse nichts umbauen, sonst zeigt die App etwas anderes, als er öffnet.
function unveraendert(adresse) {
  try {
    const { href } = new URL(adresse);
    return href === adresse || href === `${adresse}/`;
  } catch {
    return false;
  }
}

// null: keine Adresse, also kein Knopf. gueltig false: etwas stimmt nicht, die App sagt es und verlinkt nichts.
export function programm(adresse, erreichbar) {
  if (!adresse) return null;
  const lokal = LOKAL.test(adresse);
  const gueltig = adresse.length <= 200 && (lokal || HTTPS.test(adresse)) && unveraendert(adresse)
    && (erreichbar === 'überall' || erreichbar === 'nur am PC');
  if (!gueltig) return { gueltig };
  const server = new URL(adresse).hostname;
  if (ROUTER.test(server)) return { gueltig: false, router: true };
  return { gueltig, adresse, server, lokal, nurPc: lokal || erreichbar === 'nur am PC' };
}

// Als PC gilt nur ein Browser, der Windows meldet. Ein iPad gibt sich sonst als Mac aus.
export const istPc = kennung => /\bWindows NT\b/.test(kennung ?? '');

// Ganze Kalendertage seit "Stand vom", erst ab dem achten Tag, sonst null.
export function alterInTagen(text, jetzt = new Date()) {
  const treffer = /\*\*Stand vom:\*\*\s*(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!treffer) return null;
  const heute = Date.UTC(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
  const tage = (heute - Date.UTC(treffer[1], treffer[2] - 1, treffer[3])) / TAG;
  return tage > 7 ? tage : null;
}

// Ab hier die Zeilen der Startseite (Paket 030).
// Satzende nur vor einem neuen Satz. Kein Ende nach einzelnen Buchstaben ("z. B."), nach Abkürzungen und vor Monatsnamen.
// Nach einer Zahl ("die 3. Runde") endet der Satz nur am Textende oder vor einem typischen Satzanfang. Sonst ist es
// nicht zu erkennen, und die Zeile zeigt lieber zu viel als einen abgeschnittenen Satz.
const SATZANFANG = 'Der|Die|Das|Ein|Eine|Es|Er|Sie|Wir|Ich|Du|Als|Jetzt|Nun|Dann|Danach|Dazu|Alles|Nichts|Noch|Auch|Und|Aber'
  + '|Im|In|Am|An|Ab|Bis|Bei|Mit|Nach|Vor|Für|Zum|Zur';
const SATZENDE = new RegExp(String.raw`(?<!(?<!\p{L})\p{L}|(?<!\p{L})(?:bzw|ggf|ca|inkl|evtl|vgl|sog|Nr|Dr))`
  + String.raw`[.!?](?=\s+["„(]?[\p{Lu}\d]|\s*$)`
  + String.raw`(?!\s+(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\b)`
  // "B-013" und "0.7" sind keine solchen Zahlen. "3.-4." (Bereich) und "28.12." (Datum) schon (B-103). Als Datum gilt
  // Tag und Monat, aber nicht hinter "Version" oder "Tor": "Version 1.2." endet dort.
  + String.raw`(?!(?<=(?<![\p{L}\d.,-])(?:\d+\.[-–])?\d+\.`
  // Ein Zeitraum ("24.12.-28.12.", "24.-28.12.") ist auch ein Datum, "Leitstand 1.8." eine Version (B-137).
  + String.raw`|(?<![\p{L}\d.,-])(?<!(?:Version|Tor|Leitstand) )(?:\d{1,2}\.(?:\d{1,2}\.)?[-–])?`
  + String.raw`(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.)(?!\s*$|\s+["„(]?(?:${SATZANFANG})(?!\p{L})))`, 'u');

export function ersterSatz(text) {
  const ende = SATZENDE.exec(text);
  return ende ? text.slice(0, ende[0] === '.' ? ende.index : ende.index + 1) : text;
}

// Die Zeile "Sprint" in der Form des Leitstands: "5, Ziel, 2 von 6 Paketen fertig", auch mit "Ziel:" davor und einem
// Zusatz in Klammern danach (Paket 074). Die Zahlen kommen, wie sie dastehen: Die App zählt nicht selbst.
const SPRINTZEILE = /^(\d+),[ \t]*(?:Ziel:[ \t]*)?(.+),[ \t]*(\d+) von (\d+) Pakete?n? fertig\.?(?:[ \t]*\([^()]*\)\.?)?$/;

export function laufenderSprint(text) {
  const treffer = SPRINTZEILE.exec(ohneZeichen(feld(text, 'Sprint')));
  if (!treffer) return null;
  const [, nummer, ziel, fertig, gesamt] = treffer;
  return { nummer, ziel, fertig, gesamt };
}

export const sprintFortschritt = ({ nummer, fertig, gesamt }) =>
  `Sprint ${nummer}: ${fertig} von ${gesamt} ${Number(gesamt) === 1 ? 'Paket' : 'Paketen'} fertig`;

// Der Satz in der Zeile der Startseite. Ist die KI dran, zählt der laufende Sprint: "Wo wir stehen" blickt oft zurück.
export function startSatz({ signal, naechster, kurz, laufend }) {
  if (signal === 'gruen' && laufend) return sprintFortschritt(laufend);
  return ersterSatz(signal === 'gelb' ? naechster : kurz);
}

// Auf der Projektseite steht der Sprint, solange nicht alles fertig ist oder die KI dran ist.
export const zeigtSprint = ({ signal, laufend }) =>
  !!laufend && (signal === 'gruen' || Number(laufend.fertig) < Number(laufend.gesamt));

const DRAN = { gruen: 'KI ist dran', weiss: 'Pausiert', unbekannt: 'Unklar, wer dran ist' };

function standAlter(datum, jetzt) {
  if (!datum) return 'Datum des Stands fehlt';
  const gestern = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() - 1);
  if (datum === tag(jetzt)) return 'Stand von heute';
  return datum === tag(gestern) ? 'Stand von gestern' : `Stand vom ${datum}`;
}

// Wartet das Projekt auf den CEO: wie viel. Eine Null fällt weg, eine fehlende Gruppe bleibt als "?" sichtbar.
export function grauZeile({ signal, punkte, datum }, jetzt = new Date()) {
  if (signal !== 'gelb') return `${DRAN[signal]}, ${standAlter(datum, jetzt)}`;
  const teile = ['ausprobieren', 'entscheiden'].filter(art => punkte[art] !== 0).map(art => `${punkte[art] ?? '?'} ${art}`);
  return teile.join(', ') || 'Nichts zum Ausprobieren oder Entscheiden';
}

function zuletztKopiert(projekte, jetzt) {
  if (!projekte.length) return '';
  const zeiten = projekte.map(p => Date.parse(p.kopie?.zeit)).filter(z => !Number.isNaN(z));
  if (!zeiten.length) return 'Wann zuletzt kopiert wurde, ist unbekannt';
  return `Zuletzt ${kopierzeit(Math.max(...zeiten), jetzt).replace('Kopiert', 'kopiert')}`;
}

export const nurTeilweise = (grund = '') => /^(?:plan|fabrik)\//.test(grund);

export function uebersicht(dateien, jetzt = new Date(), meldungen = new Map(), meldungenUnlesbar = false) {
  const liste = dateien.get('projekte.md') ?? '';
  const projekte = leseProjektliste(liste).map(({ name, ordner, repo, pfad, adresse, erreichbar }) => {
    const text = dateien.get(`${ordner}/STAND.md`) ?? null;
    const kopie = dateien.get(`${ordner}/kopie.json`);
    const inhalt = text ?? '';
    const backlog = dateien.get(`${ordner}/backlog.md`);
    const liste = pakete(dateien, ordner);
    return {
      name, ordner, pfad, text,
      programm: programm(adresse, erreichbar),
      backlog: backlog === undefined ? null : ordneBacklog(leseBacklog(backlog), liste),
      pakete: liste,
      gruppen: gruppen(inhalt),
      risiken: risiken(inhalt),
      schritt: teile(inhalt, 'Nächster Schritt'),
      fehlt: text === null ? [] : fehlendes(inhalt),
      signal: signal(inhalt),
      punkte: punkte(inhalt),
      laufend: laufenderSprint(inhalt),
      kurz: absatz(inhalt, 'Wo wir stehen'),
      naechster: erstes(teile(inhalt, 'Nächster Schritt')),
      alter: alterInTagen(inhalt, jetzt),
      datum: text === null ? null : standDatum(text),
      kopie: kopie === undefined ? null : leseKopie(kopie),
      gestoertSeit: tageOhneLebenszeichen(kopie, jetzt),
      gescheitert: gescheitertSeit(meldungen.get(ordner), kopie),
      ohneLebenszeichen: ohneLebenszeichen(kopie),
      auftrag: auftragsLink(repo),
    };
  });
  const hinweis = projekte.length ? null : 'In SV-Stand fehlt die Projektliste projekte.md, oder sie ist leer.';
  return {
    projekte, hinweis, meldungenUnlesbar, beispiel: sindBeispieldaten(liste),
    zuletztKopiert: zuletztKopiert(projekte, jetzt),
    // Jedes Projekt genau einmal (Paket 030): oben, was wartet oder unklar ist, darunter der Rest.
    oben: projekte.filter(p => p.signal === 'gelb' || p.signal === 'unbekannt'),
    weitere: projekte.filter(p => p.signal !== 'gelb' && p.signal !== 'unbekannt'),
    wartend: projekte.filter(p => p.signal === 'gelb'),
    unklar: projekte.filter(p => p.signal === 'unbekannt'),
    // STAND.md steht im Grund immer vorn. Beginnt er mit "plan/" oder "fabrik/", ist der Stand frisch (B-073).
    nichtKopiert: projekte.filter(p => p.kopie?.grund && !nurTeilweise(p.kopie.grund)),
    teilweise: projekte.filter(p => nurTeilweise(p.kopie?.grund)),
    gestoert: projekte.filter(p => p.gestoertSeit !== null),
    gescheitert: projekte.filter(p => p.gescheitert !== null),
    ohneZeit: projekte.filter(p => p.ohneLebenszeichen),
  };
}

// Ab hier die Projektseite (Paket 031). Die graue Zeile im Kopf: von wann der Stand ist und wann er kopiert wurde.
export function kopfZeile({ text, datum, kopie }, jetzt = new Date()) {
  if (text === null) return 'Noch nichts kopiert';
  const kopiertUm = kopie?.zeit ? `, ${kopierzeit(kopie.zeit, jetzt).replace(/^Kopiert (?:heute, )?/, 'kopiert ')}` : '';
  return `${standAlter(datum, jetzt)}${kopiertUm}`;
}

// Die Zeilen unter "Mehr zum Projekt". "warnung": Etwas fehlt oder ist unvollständig.
function paketZeile({ pakete }) {
  if (!pakete.length) return ['Keine Pakete kopiert', true];
  const fertig = `${pakete.filter(p => p.fertig).length} von ${pakete.length} fertig`;
  const luecken = pakete.filter(p => p.fehlt.length).length;
  return luecken ? [`${fertig}, bei ${luecken} fehlen Angaben`, true] : [fertig, false];
}

function backlogZeile({ backlog }) {
  if (!backlog) return ['backlog.md fehlt', true];
  if (backlog.ohneTabelle) return ['In backlog.md ist keine Tabelle zu finden', true];
  const stand = `${backlog.fertig.length} von ${backlog.anzahl} fertig, ${backlog.offen.length} offen`;
  return backlog.sonst.length ? [`${stand}, ${backlog.sonst.length} nicht zugeordnet`, true] : [stand, false];
}

function risikoZeile({ text, risiken }) {
  if (text === null) return ['STAND.md fehlt', true];
  if (!risiken) return ['Der Abschnitt fehlt in STAND.md', true];
  const anzahl = risiken.length;
  return [anzahl === 0 ? 'nichts' : anzahl === 1 ? '1 Punkt' : `${anzahl} Punkte`, false];
}

function technikZeile({ text, auftrag }) {
  const teile = [];
  if (auftrag) teile.push(auftrag.gueltig ? 'Jetzt kopieren' : 'Angabe zum Repo ungültig');
  teile.push('Text zum Kopieren', ...(text === null ? [] : ['ganzer Stand']));
  return [teile.join(', '), auftrag?.gueltig === false];
}

const SPRINT_GRAU = {
  vorschlag: nr => `Vorschlag für Sprint ${nr} liegt vor`,
  entschieden: nr => `Sprint ${nr} ist entschieden`,
  sonst: () => 'Kein offener Vorschlag',
};
// Die Zeile gibt es nur, wenn für das Projekt eine Sprint-Datei im Lager liegt (Paket 044).
const sprintZeile = ({ sprint }) => [SPRINT_GRAU[sprint.art](sprint.nummer), false];

export function mehrZeilen(p) {
  return [['pakete', 'Pakete', paketZeile], ['backlog', 'Backlog', backlogZeile],
    ...(p.sprint ? [['sprint', 'Sprint planen', sprintZeile]] : []),
    ['risiken', 'Offen und Risiken', risikoZeile], ['technik', 'Technik', technikZeile]].map(([art, titel, zeile]) => {
    const [grau, warnung] = zeile(p);
    return { art, titel, grau, warnung };
  });
}
