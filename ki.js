// Die einzige Stelle mit Links zur KI, ihrem Namen und den vorbereiteten Texten (Entscheidung 010).
// Für eine andere KI ist nur diese Datei zu ändern.
import { istOrdner } from './leser.js';

// Fest: Kein Text aus SV-Stand gehört hinein, auch kein Ordner und kein Projektname.
const AUFTRAG = 'Lies STAND.md und mach weiter.';

export const KI_NAME = 'Claude';

export const HINWEIS = {
  pc: 'Öffnet die Desktop-App in diesem Ordner, mit vorbereitetem Text.',
  handy: 'Öffnet die App. Wähle dort unter Code, in der Liste Devices, beim PC diesen Ordner:',
};

// Ohne geprüften Ordner kein Link. Am Handy lässt sich kein Ordner mitgeben.
export function weiterLink(ordner, amPc) {
  if (!istOrdner(ordner)) return null;
  return amPc
    ? `claude://code/new?folder=${encodeURIComponent(ordner)}&q=${encodeURIComponent(AUFTRAG)}`
    : 'claude://code';
}

export const kopierText = ordner =>
  `${istOrdner(ordner) ? `Öffne den Projektordner "${ordner}".\n` : ''}${AUFTRAG}`;
