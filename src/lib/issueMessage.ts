import type { Language } from './language';

/**
 * An Issue's text in two languages. The API keeps `message` (the source text, written in Hungarian or English) and, made by Ollama in the
 * background about five minutes after the Issue's last change, `messageHu` and `messageEn` (null until they exist). They are not in the
 * generated OpenAPI types until `npm run gen:api` is run against an API that has them, so they are typed here instead of hand-editing the
 * generated file.
 */
export interface IssueMessages {
  message?: string | null;
  messageHu?: string | null;
  messageEn?: string | null;
  /** What the calculation itself said about the alert (fixed English sentences, see `systemMessageSentences`). */
  sysMessage?: string | null;
  /** The newest succeeded automatic Ollama summary (the text of the notification e-mail); `GET /api/Issue/{id}` only. */
  summaryText?: string | null;
  /**
   * The system's base feedback of an Issue nobody has given feedback on (`message` empty), in English and Hungarian: whether a similar stored
   * fault was found, what the indicator's description lists, what the statistics returned. Plain text with line breaks, made by the API from
   * stored data when the Issue is read; `GET /api/Issue/{id}` only.
   */
  baseFeedbackEn?: string | null;
  baseFeedbackHu?: string | null;
}

/** The system's base feedback in the chosen language (the other language when that is all the API sent); null when there is none. */
export function localizedBaseFeedback(issue: IssueMessages | undefined, language: Language): string | null {
  if (!issue) return null;
  return (language === 'hu' ? issue.baseFeedbackHu || issue.baseFeedbackEn : issue.baseFeedbackEn || issue.baseFeedbackHu) || null;
}

/** The text to show for the chosen language, falling back to the source text while the translation does not exist yet. */
export function localizedIssueMessage(issue: IssueMessages | undefined, language: Language): string | null {
  if (!issue) return null;
  const translated = language === 'hu' ? issue.messageHu : issue.messageEn;
  return translated || issue.message || null;
}

/**
 * The fixed sentences the calculation (Prediction.Calc) builds an Issue's `sysMessage` from: the alert level, then one sentence per rule that
 * found a problem. Each is a translation key (`translations.analysis.ts`), so the text can be shown in the user's language.
 */
export const SYSTEM_MESSAGE_SENTENCES = [
  'Critical alert:',
  'Warning alert:',
  'Target reached. Check equipment and adjust target if no faults.',
  'Telemetry significantly deviates from the normal. Check equipment, sensors, and monitor short-term.',
  'Telemetries deteriorating. Monitor trend and investigate possible corrections.',
  'High risk of not meeting target due to engine instability. Assess risks and prepare actions.',
] as const;

/**
 * Splits a `sysMessage` into its known sentences, in the order they appear. A part that matches none of them (a sentence a newer calculation
 * added) is kept as it is, as the last piece, so nothing is ever dropped.
 */
export function systemMessageSentences(sysMessage: string | null | undefined): string[] {
  const parts: string[] = [];
  let rest = (sysMessage ?? '').trim();
  while (rest) {
    const known = SYSTEM_MESSAGE_SENTENCES.find((sentence) => rest.startsWith(sentence));
    if (!known) {
      parts.push(rest);
      break;
    }
    parts.push(known);
    rest = rest.slice(known.length).trimStart();
  }
  return parts;
}

/** The calculation's own text in the user's language: every known sentence translated, an unknown remainder unchanged. Null when there is none. */
export function localizedSystemMessage(sysMessage: string | null | undefined, t: (text: string) => string): string | null {
  const parts = systemMessageSentences(sysMessage);
  return parts.length === 0 ? null : parts.map((part) => t(part)).join(' ');
}
