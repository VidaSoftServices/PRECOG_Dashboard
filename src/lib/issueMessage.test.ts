import { describe, expect, it } from 'vitest';
import { localizedBaseFeedback, localizedIssueMessage, localizedSystemMessage, systemMessageSentences, SYSTEM_MESSAGE_SENTENCES } from './issueMessage';
import { translate } from './language';

describe('localizedIssueMessage', () => {
  const both = { message: 'Nő a rezgés', messageHu: 'Nő a rezgés', messageEn: 'Vibration is rising' };

  it('shows the text of the chosen language, whichever language the message was written in', () => {
    expect(localizedIssueMessage(both, 'hu')).toBe('Nő a rezgés');
    expect(localizedIssueMessage(both, 'en')).toBe('Vibration is rising');
    expect(localizedIssueMessage({ message: 'Vibration is rising', messageHu: 'Nő a rezgés', messageEn: 'Vibration is rising' }, 'hu')).toBe('Nő a rezgés');
  });

  it('falls back to the source text until the translation exists', () => {
    expect(localizedIssueMessage({ message: 'Vibration is rising', messageHu: null, messageEn: null }, 'hu')).toBe('Vibration is rising');
    expect(localizedIssueMessage({ message: 'Nő a rezgés' }, 'en')).toBe('Nő a rezgés');
  });

  it('shows nothing when there is no message', () => {
    expect(localizedIssueMessage({ message: '', messageHu: null, messageEn: null }, 'hu')).toBeNull();
    expect(localizedIssueMessage(undefined, 'en')).toBeNull();
  });
});

describe('the own text of the calculation (sysMessage)', () => {
  const sys = 'Warning alert: Telemetry significantly deviates from the normal. Check equipment, sensors, and monitor short-term. Telemetries deteriorating. Monitor trend and investigate possible corrections.';

  it('is split into its fixed sentences, in order', () => {
    expect(systemMessageSentences(sys)).toEqual([
      'Warning alert:',
      'Telemetry significantly deviates from the normal. Check equipment, sensors, and monitor short-term.',
      'Telemetries deteriorating. Monitor trend and investigate possible corrections.',
    ]);
    expect(systemMessageSentences(null)).toEqual([]);
    expect(systemMessageSentences('   ')).toEqual([]);
  });

  it('keeps a sentence it does not know as it is, so nothing is dropped', () => {
    expect(systemMessageSentences('Critical alert: A new rule fired. Target reached. Check equipment and adjust target if no faults.')).toEqual([
      'Critical alert:',
      'A new rule fired. Target reached. Check equipment and adjust target if no faults.',
    ]);
  });

  it('every fixed sentence has a Hungarian text, and the whole message is written in the chosen language', () => {
    for (const sentence of SYSTEM_MESSAGE_SENTENCES) expect(translate(sentence, 'hu')).not.toBe(sentence);
    expect(localizedSystemMessage(sys, (text) => translate(text, 'en'))).toBe(sys);
    const hu = localizedSystemMessage(sys, (text) => translate(text, 'hu'));
    expect(hu).toMatch(/^Figyelmeztetés: A mért érték jelentősen eltér a szokásostól\./);
    expect(hu).toContain('A mért értékek folyamatosan romlanak.');
    expect(localizedSystemMessage('', (text) => text)).toBeNull();
  });
});

describe('localizedBaseFeedback', () => {
  it('gives the base feedback of the chosen language', () => {
    const both = { baseFeedbackEn: 'Similar stored fault: none.', baseFeedbackHu: 'Hasonló tárolt hiba: nincs.' };
    expect(localizedBaseFeedback(both, 'en')).toBe('Similar stored fault: none.');
    expect(localizedBaseFeedback(both, 'hu')).toBe('Hasonló tárolt hiba: nincs.');
  });

  it('falls back to the other language, and is null when the API sent none (an older API, a list, an Issue with a message)', () => {
    expect(localizedBaseFeedback({ baseFeedbackEn: 'Similar stored fault: none.' }, 'hu')).toBe('Similar stored fault: none.');
    expect(localizedBaseFeedback({ baseFeedbackHu: 'Hasonló tárolt hiba: nincs.', baseFeedbackEn: null }, 'en')).toBe('Hasonló tárolt hiba: nincs.');
    expect(localizedBaseFeedback({ message: 'x' }, 'en')).toBeNull();
    expect(localizedBaseFeedback({ baseFeedbackEn: '', baseFeedbackHu: null }, 'en')).toBeNull();
    expect(localizedBaseFeedback(undefined, 'hu')).toBeNull();
  });
});
