import { kopierzeit } from './leser.js';

// Erste einfache Ansicht. Texte aus dem Lager gelten als fremd und werden nur als Text eingesetzt.
function element(art, text) {
  const e = document.createElement(art);
  e.textContent = text;
  return e;
}

function projekt({ name, text, datum, kopie }) {
  const abschnitt = document.createElement('section');
  abschnitt.append(element('h2', name));
  if (kopie?.grund) {
    const warnung = element('p', kopie.grund);
    warnung.className = 'warnung';
    abschnitt.append(warnung);
  }
  if (kopie?.zeit) abschnitt.append(element('p', kopierzeit(kopie.zeit)));
  if (text === null) {
    abschnitt.append(element('p', 'noch nichts kopiert'));
  } else {
    abschnitt.append(element('p', datum ? `Stand vom ${datum}` : 'Datum des Stands fehlt'), element('pre', text));
  }
  return abschnitt;
}

export function zeigeUebersicht(ziel, { projekte, hinweis }) {
  ziel.replaceChildren(...projekte.map(projekt));
  if (hinweis) ziel.append(element('p', hinweis));
}
