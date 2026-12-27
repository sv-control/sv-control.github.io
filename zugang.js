// Zugang: der einzige Baustein, der GitHub kennt. Er liest nur.
// Der Schlüssel geht ausschließlich im Anmeldekopf an api.github.com, nie in eine Adresse oder Meldung.
const ADRESSE = 'https://api.github.com/graphql';
const SPEICHERPLATZ = 'sv-control.zugang';

// Alles in einem Abruf: das Zwischenlager des Schlüssel-Inhabers, zwei Ebenen tief.
// "viewer" erspart es, den Kontonamen in die öffentliche App zu schreiben.
// "refs": die Zweige gescheitert/<Ordner>, auf denen ein Auftrag sein Scheitern meldet (Entscheidung 011).
const ABFRAGE = `query {
  viewer { repository(name: "SV-Stand") {
    object(expression: "HEAD:") { ... on Tree { entries {
      name object {
        ... on Blob { text isTruncated }
        ... on Tree { entries { name object { ... on Blob { text isTruncated } } } }
      }
    } } }
    refs(refPrefix: "refs/heads/gescheitert/", first: 100) { nodes { name target { ... on Commit { committedDate } } } }
  } }
}`;

const TEXTE = {
  'kein-schluessel': 'Bitte den Leseschlüssel eingeben.',
  'falscher-schluessel': 'Der Schlüssel ist falsch, abgelaufen oder gesperrt. Bitte neu anlegen und eingeben.',
  'kein-zugriff': 'Der Schlüssel hat keinen Zugriff auf SV-Stand. Bitte bei GitHub seine Rechte prüfen.',
  'nicht-erreichbar': 'Das Zwischenlager ist nicht erreichbar. Bitte die Internetverbindung prüfen und später erneut versuchen.',
  'limit': 'GitHub meldet zu viele Abrufe. Bitte später erneut versuchen, spätestens in einer Stunde.',
  'unklar': 'GitHub hat unerwartet geantwortet. Bitte später erneut versuchen.',
};

export function fehlertext(grund) {
  return TEXTE[grund] ?? TEXTE.unklar;
}

// speicher ist eine Funktion, weil schon der Zugriff auf localStorage gesperrt sein kann.
const imBrowser = () => globalThis.localStorage;

export function liesSchluessel(speicher = imBrowser) {
  try { return speicher().getItem(SPEICHERPLATZ) ?? ''; } catch { return ''; }
}

export function merkeSchluessel(schluessel, speicher = imBrowser) {
  try { speicher().setItem(SPEICHERPLATZ, schluessel.trim()); } catch { /* dann gilt er nur bis zum Neuladen */ }
}

export function entferneSchluessel(speicher = imBrowser) {
  try { speicher().removeItem(SPEICHERPLATZ); } catch { /* nichts gespeichert */ }
}

function sammle(entries, vorsatz, dateien) {
  for (const { name, object } of entries) {
    if (object?.entries) sammle(object.entries, `${vorsatz}${name}/`, dateien);
    else if (typeof object?.text === 'string' && !object.isTruncated) dateien.set(vorsatz + name, object.text);
  }
}

function istLimit(antwort, meldungen) {
  return antwort.status === 429
    || antwort.headers.get('x-ratelimit-remaining') === '0'
    || antwort.headers.has('retry-after')
    || meldungen.some(m => m?.type === 'RATE_LIMITED' || /rate limit/i.test(m?.message ?? ''));
}

// Betrifft ein Fehler nur die Zusatzfrage nach den Meldezweigen?
const nurMeldezweige = m => m?.path?.[0] === 'viewer' && m.path[1] === 'repository' && m.path[2] === 'refs';

// Ergebnis: { dateien: Map<Pfad, Text>, gescheitert: Map<Ordner, Zeit>, meldungenUnlesbar } oder { fehler: Grund },
// nie beides. Die Meldungen sind eine Zugabe: Sind nur sie nicht lesbar, kommen die Stände trotzdem.
export async function holeDateien(schluessel, abrufen = (...args) => fetch(...args)) {
  const wert = (schluessel ?? '').trim();
  if (!wert) return { fehler: 'kein-schluessel' };
  if (!/^[\x21-\x7e]+$/.test(wert)) return { fehler: 'falscher-schluessel' };

  let antwort, text;
  try {
    antwort = await abrufen(ADRESSE, {
      method: 'POST',
      headers: { Authorization: `bearer ${wert}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: ABFRAGE }),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(15000),
    });
    text = await antwort.text();
  } catch {
    return { fehler: 'nicht-erreichbar' };
  }

  let inhalt = null;
  try { inhalt = JSON.parse(text); } catch { /* bleibt null */ }

  if (antwort.status === 401) return { fehler: 'falscher-schluessel' };
  if (antwort.status >= 500) return { fehler: 'nicht-erreichbar' };
  if (antwort.status === 403 || antwort.status === 429) {
    return { fehler: istLimit(antwort, [inhalt]) ? 'limit' : 'kein-zugriff' };
  }
  if (antwort.status !== 200) return { fehler: 'unklar' };

  const meldungen = inhalt?.errors ?? [];
  const lager = inhalt?.data?.viewer?.repository;
  const meldungenUnlesbar = meldungen.length > 0 && !!lager?.object && meldungen.every(nurMeldezweige);
  if (meldungen.length && istLimit(antwort, meldungen)) return { fehler: 'limit' };
  if (meldungen.length && !meldungenUnlesbar) {
    const verwehrt = meldungen.some(m => m?.type === 'NOT_FOUND' || m?.type === 'FORBIDDEN');
    return { fehler: verwehrt ? 'kein-zugriff' : 'unklar' };
  }
  if (lager === null) return { fehler: 'kein-zugriff' };
  if (lager === undefined) return { fehler: 'unklar' };

  const dateien = new Map();
  sammle(lager.object?.entries ?? [], '', dateien);
  const gescheitert = new Map();
  for (const zweig of lager.refs?.nodes ?? []) {
    if (zweig?.target?.committedDate) gescheitert.set(zweig.name, zweig.target.committedDate);
  }
  return { dateien, gescheitert, meldungenUnlesbar };
}
