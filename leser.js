// Leser: reine Funktionen. Text hinein, Angaben und Hinweise heraus.
const zellen = zeile => zeile.trim().replace(/^\||\|$/g, '').split('|').map(z => z.trim().replace(/^`|`$/g, ''));

export function leseProjektliste(text) {
  const zeilen = text.split(/\r?\n/).filter(z => z.trim().startsWith('|')).map(zellen);
  const [kopf = [], ...rest] = zeilen;
  const name = kopf.indexOf('Name');
  const ordner = kopf.indexOf('Ordner in SV-Stand');
  const repo = kopf.indexOf('Repo bei GitHub');
  const pfad = kopf.indexOf('Ordner auf dem PC');
  if (name < 0 || ordner < 0) return [];
  return rest
    .filter(z => z[name] && z[ordner] && !/^:?-+:?$/.test(z[name]))
    .map(z => ({ name: z[name], ordner: z[ordner], repo: z[repo] ?? '', pfad: z[pfad] ?? '' }));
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

// Die Seite des Kopierauftrags bei GitHub. Die Projektliste ist fremder Text: nur "Konto/Repo" wird zum Link.
export function auftragsLink(repo) {
  const treffer = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/([A-Za-z0-9._-]{1,100})$/.exec(repo ?? '');
  if (!treffer || treffer[1] === '.' || treffer[1] === '..') return null;
  return `https://github.com/${repo}/actions/workflows/kopieren.yml`;
}

const zwei = zahl => String(zahl).padStart(2, '0');
const tag = d => `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`;

export function kopierzeit(zeit, jetzt = new Date()) {
  const d = new Date(zeit);
  const wann = tag(d) === tag(jetzt) ? 'heute' : `am ${tag(d)}`;
  return `Kopiert ${wann}, ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

// Ab hier die Angaben der Startseite, nach der Form, die der Leitstand für STAND.md vorgibt.
const feld = (text, name) => new RegExp(String.raw`^\*\*${name}:\*\*[ \t]*(.*)$`, 'm').exec(text)?.[1].trim() ?? '';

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
function zeilenUnter(text, titel) {
  const zeilen = text.split(/\r?\n/);
  const start = zeilen.findIndex(z => /^##[ \t]/.test(z) && z.slice(2).trim() === titel);
  if (start < 0) return [];
  const rest = zeilen.slice(start + 1);
  const ende = rest.findIndex(z => /^##?[ \t]/.test(z));
  return ende < 0 ? rest : rest.slice(0, ende);
}

const ohneZeichen = text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '').trim();

export function absatz(text, titel) {
  const zeilen = zeilenUnter(text, titel).map(z => z.trim());
  const start = zeilen.findIndex(Boolean);
  if (start < 0) return '';
  const ende = zeilen.indexOf('', start);
  return ohneZeichen(zeilen.slice(start, ende < 0 ? undefined : ende).join(' '));
}

// "nichts", "noch nichts Neues", "keine", ein Strich. Mit "außer", "aber" und Verwandten ist es doch etwas (B-060).
const NICHTS = /^(?:(?:noch|derzeit|aktuell|zurzeit|momentan) +)?(?:nichts|keine[sr]?)(?: +(?:offen(?:e[n]?)?|neues|weiteres|mehr|wichtiges|dringendes|punkte|fragen|auszuprobieren|zu (?:tun|entscheiden|prüfen|testen|klicken)))*(?=$|[.,;:!]| *\()/i;
const zaehlt = wert => wert !== '' && !/^[-–—]+$/.test(wert) && !(NICHTS.test(wert) && !/(?:außer|\baber\b|\bbis auf\b|\bnur\b)/i.test(wert));
const PUNKT = /^([ \t]*)([-*+]|\d+[.)])(?:[ \t]+(.*))?$/;

// Andere Gruppen aus der Vorlage und den Projekten. Was dort steht, zählt nicht und fehlt auch nicht.
const ANDERE = /^(?:getroffene|vorschläge|selbst|sonstiges)\b/i;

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
      } else if (ANDERE.test(inhalt)) {
        andere = true;
        name = null;
        punkt = null;
      } else if (name && stil !== 'tief') {
        stil = 'flach'; // Punkte ohne Einrückung, auch mit Doppelpunkt am Ende
        ohneEinzug = true;
        nimm(inhalt);
      } else if (!(andere && ohneEinzug)) {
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

// Ein ganzer Abschnitt als Absätze ('p') und Listenpunkte ('ul', 'ol').
export function teile(text, titel) {
  const liste = [];
  let offen = null; // nimmt Folgezeilen auf
  for (const zeile of zeilenUnter(text, titel)) {
    const treffer = PUNKT.exec(zeile);
    const inhalt = ohneZeichen(treffer ? treffer[3] ?? '' : zeile.replace(/^#+[ \t]+/, ''));
    if (!inhalt) offen = null;
    else if (!treffer && offen && !inhalt.startsWith('|')) offen.text += ` ${inhalt}`;
    else {
      offen = { art: !treffer ? 'p' : /\d/.test(treffer[2]) ? 'ol' : 'ul', text: inhalt };
      liste.push(offen);
    }
  }
  return liste;
}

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

// Der Text wird in eine KI eingefügt, und projekte.md ist fremder Text. Deshalb streng: keine Leerzeichen,
// keine Punkte, höchstens sechs kurze Ordner mit je höchstens zwei Trennstrichen. Sonst bleibt der Ordner weg.
const ORDNER = /^[A-Za-z]:(?:\\(?=[^\\]{1,30}(?:\\|$))[A-Za-z0-9ÄÖÜäöüß]+(?:[_-][A-Za-z0-9ÄÖÜäöüß]+){0,2}){1,6}\\?$/;
export const istOrdner = pfad => typeof pfad === 'string' && pfad.length <= 100 && ORDNER.test(pfad);
export const weiterText = pfad =>
  `${istOrdner(pfad) ? `Öffne den Projektordner "${pfad}".\n` : ''}Lies STAND.md und mach weiter.`;

// Ganze Kalendertage seit "Stand vom", erst ab dem achten Tag, sonst null.
export function alterInTagen(text, jetzt = new Date()) {
  const treffer = /\*\*Stand vom:\*\*\s*(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!treffer) return null;
  const heute = Date.UTC(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
  const tage = (heute - Date.UTC(treffer[1], treffer[2] - 1, treffer[3])) / TAG;
  return tage > 7 ? tage : null;
}

export function uebersicht(dateien, jetzt = new Date()) {
  const liste = dateien.get('projekte.md') ?? '';
  const projekte = leseProjektliste(liste).map(({ name, ordner, repo, pfad }) => {
    const text = dateien.get(`${ordner}/STAND.md`) ?? null;
    const kopie = dateien.get(`${ordner}/kopie.json`);
    const inhalt = text ?? '';
    return {
      name, ordner, pfad, text,
      gruppen: gruppen(inhalt),
      risiken: risiken(inhalt),
      schritt: teile(inhalt, 'Nächster Schritt'),
      fehlt: text === null ? [] : fehlendes(inhalt),
      signal: signal(inhalt),
      punkte: punkte(inhalt),
      kurz: absatz(inhalt, 'Wo wir stehen'),
      naechster: teile(inhalt, 'Nächster Schritt')[0]?.text ?? '',
      alter: alterInTagen(inhalt, jetzt),
      datum: text === null ? null : standDatum(text),
      kopie: kopie === undefined ? null : leseKopie(kopie),
      gestoertSeit: tageOhneLebenszeichen(kopie, jetzt),
      auftrag: auftragsLink(repo),
    };
  });
  const hinweis = projekte.length ? null : 'In SV-Stand fehlt die Projektliste projekte.md, oder sie ist leer.';
  return {
    projekte, hinweis, beispiel: sindBeispieldaten(liste),
    wartend: projekte.filter(p => p.signal === 'gelb'),
    unklar: projekte.filter(p => p.signal === 'unbekannt'),
    nichtKopiert: projekte.filter(p => p.kopie?.grund),
    gestoert: projekte.filter(p => p.gestoertSeit !== null),
  };
}
