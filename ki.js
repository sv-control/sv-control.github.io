// Die einzige Stelle mit Links zur KI, ihrem Namen und den vorbereiteten Texten (Entscheidung 010).
// Für eine andere KI ist nur diese Datei zu ändern.
import { istOrdner } from './leser.js';

// Fest: Kein Text aus SV-Stand gehört hinein, auch kein Ordner und kein Projektname.
const AUFTRAG = 'Lies STAND.md und mach weiter.';

// Starttext für eine neue Idee. Er wird mit der App öffentlich: nichts Internes, nichts aus der Rollendatei.
export const IDEE_TEXT = 'Ich habe eine neue Idee. Sei mein Advocatus Diaboli und fordere mich heraus: '
  + 'Warum braucht es das, und was genau soll entstehen? Frag mich Schritt für Schritt, jeweils nur eine Sache, '
  + 'das Heikelste zuerst. Widersprich mir, wenn dich eine Antwort nicht überzeugt. Entscheiden werde ich selbst. '
  + 'Baue noch nichts. Lass dir zuerst die Idee erzählen.';

export const KI_NAME = 'Claude';

export const HINWEIS = {
  pc: 'Öffnet die Desktop-App in diesem Ordner, mit vorbereitetem Text.',
  handy: 'Öffnet die App mit vorbereitetem Text. Wähle dort unter Code, in der Liste Devices, beim PC diesen Ordner:',
  ideePc: 'Öffnet in der Desktop-App einen neuen Chat mit diesem Starttext:',
  ideeHandy: 'Öffnet in der App einen neuen Chat mit diesem Starttext. Öffnet sich kein neuer Chat, kopiere den Text und füge ihn selbst ein:',
};

// Ohne geprüften Ordner kein Link. Am Handy lässt sich kein Ordner mitgeben, nur der Text.
export function weiterLink(ordner, amPc) {
  if (!istOrdner(ordner)) return null;
  const ordnerTeil = amPc ? `folder=${encodeURIComponent(ordner)}&` : '';
  return `claude://code/new?${ordnerTeil}q=${encodeURIComponent(AUFTRAG)}`;
}

export const ideeLink = () => `claude://claude.ai/new?q=${encodeURIComponent(IDEE_TEXT)}`;

export const kopierText = ordner =>
  `${istOrdner(ordner) ? `Öffne den Projektordner "${ordner}".\n` : ''}${AUFTRAG}`;
