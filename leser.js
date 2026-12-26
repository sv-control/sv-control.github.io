// Leser: reine Funktionen. Text hinein, Angaben und Hinweise heraus.
const zellen = zeile => zeile.trim().replace(/^\||\|$/g, '').split('|').map(z => z.trim().replace(/^`|`$/g, ''));

export function leseProjektliste(text) {
  const zeilen = text.split(/\r?\n/).filter(z => z.trim().startsWith('|')).map(zellen);
  const [kopf = [], ...rest] = zeilen;
  const name = kopf.indexOf('Name');
  const ordner = kopf.indexOf('Ordner in SV-Stand');
  if (name < 0 || ordner < 0) return [];
  return rest
    .filter(z => z[name] && z[ordner] && !/^:?-+:?$/.test(z[name]))
    .map(z => ({ name: z[name], ordner: z[ordner] }));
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

const zwei = zahl => String(zahl).padStart(2, '0');
const tag = d => `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`;

export function kopierzeit(zeit, jetzt = new Date()) {
  const d = new Date(zeit);
  const wann = tag(d) === tag(jetzt) ? 'heute' : `am ${tag(d)}`;
  return `Kopiert ${wann}, ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

export function uebersicht(dateien) {
  const liste = dateien.get('projekte.md') ?? '';
  const projekte = leseProjektliste(liste).map(({ name, ordner }) => {
    const text = dateien.get(`${ordner}/STAND.md`) ?? null;
    const kopie = dateien.get(`${ordner}/kopie.json`);
    return {
      name, text,
      datum: text === null ? null : standDatum(text),
      kopie: kopie === undefined ? null : leseKopie(kopie),
    };
  });
  const hinweis = projekte.length ? null : 'In SV-Stand fehlt die Projektliste projekte.md, oder sie ist leer.';
  return { projekte, hinweis, beispiel: sindBeispieldaten(liste) };
}
