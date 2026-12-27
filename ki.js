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

// "Etwas ändern": nur zum Kopieren, kein Link. Auch dieser Text wird öffentlich.
export const AENDERN_TEXT = 'Ich möchte an meiner KI-Fabrik etwas ändern. Arbeite dafür im eigenen Repo des Leitstands, '
  + 'nicht im Ordner leitstand/ eines Produkts. Frag mich zuerst, was anders werden soll, schlag mir die Änderung vor '
  + 'und setze sie erst um, wenn ich zustimme.';

export const KI_NAME = 'Claude';
// So heißt der Bereich, in dem der Ordner geöffnet wird.
export const KI_ORDNER = `${KI_NAME} Code`;

export const HINWEIS = {
  handy: 'In Claude unter Code, Devices, diesen Ordner wählen:',
  idee: `Öffnet einen neuen Chat in ${KI_NAME}`,
  ideePc: 'Mit diesem Starttext:',
  ideeHandy: 'Mit diesem Starttext. Öffnet sich kein neuer Chat, kopiere den Text und füge ihn selbst ein:',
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
