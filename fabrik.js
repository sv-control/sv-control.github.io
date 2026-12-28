// Die Fabrik (Paket 038 und 039): reine Funktionen. Text aus SV-Stand hinein, Phasen, Tore, Rollen und Hinweise heraus.
// Die App kennt nur den Aufbau der Dateien, kein Text daraus steht hier (Entscheidung 012).
import { feld, ohneZeichen, zeilenUnter, leseKopie, signal } from './leser.js';

// Der Kopierauftrag legt die Dateien nebeneinander in den Ordner von SV Control.
const ORDNER = 'sv-control';
const VON_DIR = text => text.replace(/\bmit dem CEO\b/g, 'mit dir').replace(/\bCEO\b/g, 'Du');
const TOR = /^[\p{L}-]*\bTor(?: \d+)?$/u;
const zellen = zeile => zeile.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(z => ohneZeichen(z.replaceAll('\\|', '|')));

// Aus der Tabelle "Phasen im Überblick". null: keine Tabelle mit diesen Spalten.
function tabelle(text) {
  const [kopf, ...zeilen] = zeilenUnter(text, 'Phasen im Überblick').filter(z => z.trim().startsWith('|')).map(zellen);
  const [phase, wer, danach] = ['Phase', 'Wer', 'Danach'].map(name => kopf?.indexOf(name) ?? -1);
  if (phase < 0 || wer < 0 || danach < 0) return null;
  const phasen = [];
  const ohneNummer = [];
  for (const z of zeilen) {
    if (z.every(zelle => /^:?-+:?$/.test(zelle))) continue;
    const treffer = /^(\d{1,2})(?!\d)[ \t]*[·.:–-]?[ \t]*(.+)$/.exec(z[phase] ?? '');
    if (!treffer) {
      ohneNummer.push(z[phase] ?? '');
      continue;
    }
    const weiter = z[danach] ?? '';
    phasen.push({ nr: Number(treffer[1]), name: treffer[2], wer: VON_DIR(z[wer] ?? ''),
      danach: VON_DIR(weiter), tor: TOR.test(weiter) ? weiter : '' });
  }
  return { phasen: phasen.sort((a, b) => a.nr - b.nr), ohneNummer };
}

// Aus dem Diagramm nur die Titel der Gruppen und die Pfeile, die zurück führen. Gezeichnet wird es nicht.
function diagramm(text) {
  const titel = new Map(); // Nummer der Phase zu Gruppentitel
  const zurueck = [];
  const tore = []; // Nummern der Phasen, hinter denen ein Tor gezeichnet ist
  let ohneTitel = false;
  let gruppe = '';
  for (const zeile of /^```mermaid\s*$([\s\S]*?)^```/m.exec(text)?.[1].split(/\r?\n/) ?? []) {
    const beginn = /^\s*subgraph\s+[^\s[]+\s*\["?([^"\]]+)"?\]/.exec(zeile);
    const pfeil = /^\s*P(\d+)\s*--\s*"([^"]+)"\s*-->\s*P(\d+)\b/.exec(zeile);
    for (const [, nr] of zeile.replace(/"[^"]*"/g, '').matchAll(/\bP(\d+)(?:\[\])?\s*-->\s*T\d/g)) tore.push(Number(nr));
    if (!beginn && /^\s*subgraph\b/.test(zeile)) ohneTitel = true;
    if (beginn) gruppe = beginn[1].trim();
    else if (/^\s*end\s*$/.test(zeile)) gruppe = '';
    else if (gruppe) {
      for (const [, nr] of zeile.replace(/"[^"]*"/g, '').matchAll(/\bP(\d+)\b/g)) if (!titel.has(Number(nr))) titel.set(Number(nr), gruppe); // ein Rückweg verschiebt nichts
    }
    if (pfeil && Number(pfeil[3]) <= Number(pfeil[1])) {
      zurueck.push({ von: Number(pfeil[1]), nach: Number(pfeil[3]), text: pfeil[2].replace(/<br\s*\/?>/g, ' ') });
    }
  }
  return { titel, zurueck, tore, ohneTitel };
}

// Die Rückwege einer Gruppe als Text. Ohne Pfeile im Diagramm: was unter "Danach" mehr ist als die nächste Phase.
function rueckwege(gruppe, alle, zurueck) {
  const name = nr => {
    const p = alle.find(x => x.nr === nr);
    return p ? `Phase ${nr} (${p.name})` : `Phase ${nr}`;
  };
  if (!zurueck.length) {
    return gruppe.filter(p => p.danach && !p.tor && !/^Phase \d+$/.test(p.danach))
      .map(p => `Nach ${name(p.nr)}: ${p.danach}`);
  }
  return gruppe.flatMap(p => zurueck.filter(z => z.von === p.nr)
    .map(z => `Von ${name(z.von)} zu ${name(z.nach)}: ${VON_DIR(z.text)}`));
}

// Name aus der Überschrift, Aufgabe aus dem ersten Absatz danach.
function rolle(datei, text) {
  const zeilen = text.split(/\r?\n/).map(z => z.trim());
  const kopf = zeilen.findIndex(z => /^#[ \t]/.test(z));
  const rest = zeilen.slice(kopf + 1);
  const start = rest.findIndex(Boolean);
  const absatz = [];
  for (const z of start < 0 ? [] : rest.slice(start)) {
    if (!z || /^(?:#|\||```|[-*+] |\d+[.)] )/.test(z)) break;
    absatz.push(z);
  }
  const name = kopf < 0 ? '' : ohneZeichen(zeilen[kopf].slice(1)).replace(/^Rolle:\s*/, '');
  return { name: name || datei, aufgabe: ohneZeichen(absatz.join(' ')) };
}

// Die erste Tabelle mit den Spalten Rolle, Modell und Aufwand. null: keine zu finden.
function stufen(text) {
  const zeilen = text.split(/\r?\n/).map(z => z.trim());
  for (let i = 0; i < zeilen.length; i++) {
    if (!zeilen[i].startsWith('|')) continue;
    const spalten = ['Rolle', 'Modell', 'Aufwand'].map(name => zellen(zeilen[i]).indexOf(name));
    if (spalten.some(s => s < 0)) continue;
    const liste = [];
    for (const zeile of zeilen.slice(i + 1)) {
      if (!zeile.startsWith('|')) break;
      const z = zellen(zeile);
      if (z.every(zelle => /^:?-+:?$/.test(zelle))) continue;
      const [name, modell, aufwand] = spalten.map(s => z[s] ?? '');
      liste.push({ name, modell, aufwand });
    }
    return liste;
  }
  return null;
}

// Der Abschnitt "Zuordnung je KI" im Wortlaut, je Unterabschnitt. Zugeordnet ist, wo ein Modell genannt wird.
function zuordnungJeKi(text) {
  const bloecke = [];
  for (const roh of zeilenUnter(text, 'Zuordnung je KI')) {
    const zeile = roh.trim();
    if (!zeile) continue;
    const titel = /^###[ \t]+(.+)$/.exec(zeile)?.[1];
    if (titel || !bloecke.length) bloecke.push({ titel: titel ? ohneZeichen(titel) : '', stuecke: [], modell: false });
    if (titel) continue;
    const punkt = /^[-*+][ \t]+(.+)$/.exec(zeile)?.[1];
    const block = bloecke.at(-1);
    if (punkt?.startsWith('**Modell:**')) block.modell = true;
    block.stuecke.push({ art: punkt ? 'ul' : 'p', text: ohneZeichen(punkt ?? zeile) });
  }
  return bloecke;
}

// Jede Rollendatei ergibt eine Karte: in der Reihenfolge der Tabelle, die übrigen dahinter.
function leseRollen(dateien) {
  const vorne = `${ORDNER}/fabrik-rollen-`;
  const gelesen = [...dateien.keys()].filter(pfad => pfad.startsWith(vorne) && pfad.endsWith('.md')).sort()
    .map(pfad => rolle(pfad.slice(vorne.length, -3), dateien.get(pfad)));
  const denktiefe = dateien.get(`${ORDNER}/fabrik-handbuch-denktiefe.md`);
  const tabelleDazu = denktiefe === undefined ? null : stufen(denktiefe);
  const bloecke = zuordnungJeKi(denktiefe ?? '');
  const ki = bloecke.filter(b => b.modell && b.titel).map(b => b.titel).join(', ');
  const hinweise = [];
  if (!gelesen.length) hinweise.push('Die Rollen (fabrik/rollen/) fehlen.');
  if (denktiefe === undefined) hinweise.push('Modell und Aufwand (fabrik/handbuch/denktiefe.md) fehlen.');
  else if (!tabelleDazu?.length) hinweise.push('In fabrik/handbuch/denktiefe.md ist keine Tabelle mit Rolle, Modell und Aufwand zu finden.');
  else if (!ki) hinweise.push('Welche KI die Rollen übernimmt, ist unter "Zuordnung je KI" nicht zu finden.');
  const gleich = name => name.toLowerCase();
  const reihe = (tabelleDazu ?? []).map(z => gleich(z.name));
  const platz = r => (reihe.indexOf(gleich(r.name)) + 1 || reihe.length + 1);
  const rollen = gelesen.sort((a, b) => platz(a) - platz(b)).map(r => {
    const zeile = tabelleDazu?.find(z => gleich(z.name) === gleich(r.name));
    return { ...r, modell: zeile?.modell ?? '', aufwand: zeile?.aufwand ?? '', ki: zeile ? ki : '' };
  });
  const namen = new Set(gelesen.map(r => gleich(r.name)));
  const ohneDatei = gelesen.length ? (tabelleDazu ?? []).filter(z => !namen.has(gleich(z.name))).map(z => z.name) : [];
  if (ohneDatei.length) hinweise.push(`In der Tabelle stehen Rollen ohne eigene Datei: ${ohneDatei.join(', ')}`);
  return { rollen, rollenHinweise: hinweise,
    zuordnung: bloecke.map(({ titel, stuecke }) => ({ titel, stuecke })) };
}

export function leseFabrik(dateien) {
  const rollen = leseRollen(dateien);
  const version = dateien.get(`${ORDNER}/fabrik-VERSION`)?.trim();
  const ablauf = dateien.get(`${ORDNER}/fabrik-handbuch-ablauf.md`)?.replace(/\r\n/g, '\n');
  const kopie = dateien.get(`${ORDNER}/kopie.json`);
  const grund = kopie === undefined ? '' : leseKopie(kopie).grund;
  const stelle = grund.indexOf('fabrik/');
  const hinweise = stelle < 0 ? [] : [`Beim Kopieren: ${grund.slice(stelle)}`];
  const gueltig = /^\d{1,3}(\.\d{1,3}){1,3}$/.test(version ?? '') ? version : null;
  if (version === undefined && ablauf === undefined) {
    // Fehlt alles, reicht der eine Satz.
    const nichts = !rollen.rollen.length && dateien.get(`${ORDNER}/fabrik-handbuch-denktiefe.md`) === undefined;
    return { ...(nichts ? { rollen: [], rollenHinweise: [], zuordnung: [] } : rollen), version: null, gruppen: [], hinweise: [...hinweise, 'Die Fabrik-Angaben fehlen in SV-Stand.'] };
  }
  if (!gueltig) hinweise.push('Die Version des Leitstands (fabrik/VERSION) fehlt oder ist unlesbar.');
  if (ablauf === undefined) {
    hinweise.push('Der Ablauf (fabrik/handbuch/ablauf.md) fehlt.');
    return { ...rollen, version: gueltig, gruppen: [], hinweise };
  }
  const gelesen = tabelle(ablauf);
  if (!gelesen?.phasen.length) hinweise.push('In fabrik/handbuch/ablauf.md ist keine Tabelle der Phasen zu finden.');
  if (gelesen?.ohneNummer.length) hinweise.push(`In der Tabelle der Phasen steht ohne Nummer: ${gelesen.ohneNummer.join(', ')}`);
  const phasen = gelesen?.phasen ?? [];
  const { titel, zurueck, tore, ohneTitel } = diagramm(ablauf);
  const nummern = phasen.map(p => p.nr);
  const doppelt = [...new Set(nummern.filter((nr, i) => nummern.indexOf(nr) !== i))];
  if (doppelt.length) hinweise.push(`In der Tabelle der Phasen ist eine Phasennummer doppelt: ${doppelt.join(', ')}`);
  for (const p of phasen) {
    if (tore.includes(p.nr) && !p.tor) {
      hinweise.push(`Nach Phase ${p.nr} zeigt das Diagramm ein Tor, die Tabelle unter "Danach" aber keines.`);
    }
  }
  if (ohneTitel) hinweise.push('Ein Abschnitt im Diagramm hat keinen lesbaren Titel.');
  if (phasen.length && !titel.size) hinweise.push('Die Titel der Abschnitte fehlen, die Phasen stehen ohne Gruppen.');
  const gruppen = [];
  for (const p of phasen) {
    const t = titel.get(p.nr) ?? '';
    if (gruppen.at(-1)?.titel !== t) gruppen.push({ titel: t, phasen: [] });
    gruppen.at(-1).phasen.push(p);
  }
  for (const g of gruppen) g.rueckwege = rueckwege(g.phasen, phasen, zurueck);
  return { ...rollen, version: gueltig, gruppen, hinweise };
}

// Von der Zeile "Phase" zählt nur die Zahl am Anfang, die Namen dahinter nicht. null: nicht erkennbar.
function phaseVon(text) {
  const wert = ohneZeichen(feld(text ?? '', 'Phase'));
  const treffer = /^(\d{1,2})(?!\d)/.exec(wert);
  return treffer && !wert.includes('|') ? Number(treffer[1]) : null;
}

// Jedes Projekt genau einmal: unter "pausiert", bei seiner Phase oder in "ohne".
export function stationen({ gruppen }, alle) {
  const ruht = x => signal(x.text ?? '') === 'weiss';
  const projekte = alle.filter(x => !ruht(x));
  // Bei doppelter Nummer gilt wie an den Stationen die erste Phase.
  const letzte = nr => {
    const p = gruppen.flatMap(g => g.phasen).find(x => x.nr === nr);
    return p ? `${p.nr} ${p.name}` : null;
  };
  const bekannt = new Set(gruppen.flatMap(g => g.phasen.map(p => p.nr)));
  const vergeben = new Set(); // bei doppelter Nummer steht das Projekt nur an der ersten Phase
  const an = nr => {
    if (vergeben.has(nr)) return [];
    vergeben.add(nr);
    return projekte.filter(x => phaseVon(x.text) === nr);
  };
  return {
    gruppen: gruppen.map(g => ({ ...g, phasen: g.phasen.map(p => ({ ...p, projekte: an(p.nr) })) })),
    ohne: projekte.filter(x => !bekannt.has(phaseVon(x.text))),
    pausiert: alle.filter(ruht).map(x => ({ ...x, letztePhase: letzte(phaseVon(x.text)) })),
  };
}
