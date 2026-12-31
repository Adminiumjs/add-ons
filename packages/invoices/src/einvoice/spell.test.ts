/** What the page of a PDF says where its fonts have no letter for something. */
import { describe, expect, it } from 'vitest';

import { undrawnCharacters } from '../pdf/helvetica.ts';
import { wordsFor } from '../render/words.ts';
import { spelt, speltPage } from './spell.ts';

describe('a text in the letters there are', () => {
  it.each([
    ['Müller & Söhne, 5 m² – 12 €', 'Müller & Söhne, 5 m² – 12 €', false],
    ['Žižkov Işık ≥ 5', 'Žižkov Işık ≥ 5', false],
    ['Montage → Hamburg ✓', 'Montage -> Hamburg OK', false],
    ['fertig ✔️', 'fertig OK', false],
    ['100 ₹', '100 INR', false],
    ['Щедрий Борщ', 'Shchedriy Borshch', true],
    ['ЩЕДРИЙ', 'SHCHEDRIY', true],
    ['Юлия Ёлкина', 'Yuliya Yolkina', true],
    ['Καφέ Ουρανός ΑΕ', 'Kafe Ouranos AE', true],
    ['ΟΥΡΑΝΟΣ', 'OURANOS', true],
    ['Ψυχή', 'Psychi', true],
    ['5 μm, 10 Ω', '5 µm, 10 Ohm', false],
    ['β', 'beta', false],
    ['上海 GmbH', '?? GmbH', true],
    ['مرحبا', '?????', true],
    ['👩‍🔧 und 🦁', '? und ?', true],
    ['STRAẞE', 'STRASSE', true],
    ['Nguyễn Hữu Đạt', 'Nguyen Huu Đat', true],
    ['Teil ①, 2⅓ h, 10⁵, CO₂', 'Teil 1, 2 1⁄3 h, 10^5, CO2', true],
    ['Ａ１', 'A1', true],
    ['Rabatt\u0336 alt', 'Rabatt alt', true],
    ['Ευαγγελία Παπαδοπούλου', 'Evangelia Papadopoulou', true],
    ['ΕΥΑΓΓΕΛΙΑ Αυτοκίνητα', 'EVANGELIA Aftokinita', true],
    ['٣٥٠ ۴۵', '350 45', true],
    ['5 \u2126, \u2206t, Oʼ', '5 Ohm, Deltat, O’', false],
    // Without their stroke these would say the opposite.
    ['A ≰ B, A ≱ B, A ≮ B, A ≯ B, A ∉ B', 'A ? B, A ? B, A ? B, A ? B, A ? B', true],
    ['A <\u0338 B, A ≤\u0338 B, A ≠ B, A =\u0338 B', 'A ? B, A ? B, A ≠ B, A ≠ B', true],
  ])('%s', (typed, written, changed) => {
    expect(spelt(typed)).toEqual({ text: written, changed });
    expect(undrawnCharacters(spelt(typed).text)).toEqual([]);
  });

  it('is one the PDF can draw whatever it was, and never nothing where there was something', () => {
    for (let code = 0x20; code < 0x1_f900; code += code < 0x3100 ? 1 : 37) {
      if (code >= 0xd800 && code <= 0xdfff) continue;
      const letter = String.fromCodePoint(code);
      const { text } = spelt(`a${letter}b`);
      expect(undrawnCharacters(text), code.toString(16)).toEqual([]);
      if (/[\p{L}\p{N}\p{S}\p{P}]/u.test(letter) && !/[ЪЬъь]/.test(letter)) expect(text.length, `${code.toString(16)} ${letter}`).toBeGreaterThan(2);
    }
  });

  it('says on the page that it did so, once, above the foot; for a sign alone there is nothing to say', () => {
    const page = (text: string) => ({ locale: 'de-DE', rtl: false, accent: '#000', voidMark: null, name: 'Rechnung', blocks: [{ kind: 'title', text }, { kind: 'signature', text: 'Studio' }] }) as unknown as Parameters<typeof speltPage>[0];
    const told = wordsFor('de-DE').lettersReplaced;
    expect(speltPage(page('Кафе'), told).blocks).toEqual([{ kind: 'title', text: 'Kafe' }, { kind: 'passage', heading: '', lines: [told] }, { kind: 'signature', text: 'Studio' }]);
    expect(speltPage(page('a → b'), told).blocks).toEqual([{ kind: 'title', text: 'a -> b' }, { kind: 'signature', text: 'Studio' }]);
  });

  it('has the sentence itself in letters it can draw', () => {
    for (const locale of ['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK']) expect(undrawnCharacters(wordsFor(locale).lettersReplaced), locale).toEqual([]);
  });
});
