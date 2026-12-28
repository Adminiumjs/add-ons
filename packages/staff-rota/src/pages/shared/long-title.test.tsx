// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import '../testing/host.tsx';
import { LongTitle } from './PageFrame.tsx';

/** The bar's heading, with room for so many pixels. */
function bar(words: string, needs: number, room: number): HTMLElement {
  const head = document.createElement('h1');
  head.textContent = words;
  Object.defineProperties(head, { scrollWidth: { value: Math.max(needs, room) }, clientWidth: { value: room } });
  document.body.append(head);
  return head;
}
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});
const again = (): string | null => document.querySelector('[data-part="long-title"]')?.textContent ?? null;

describe('a title the bar has no room for', () => {
  it('stands once more in the page, even where a hair is missing, and only for the eye', () => {
    bar('Wann ich nicht kann', 153, 152);
    render(<LongTitle title="Wann ich nicht kann" />);
    expect(again()).toBe('Wann ich nicht kann');
    expect(document.querySelector('[data-part="long-title"]')!.getAttribute('aria-hidden')).toBe('true');
  });
  it('one that fits, or another heading, does not', () => {
    bar('Me', 20, 152);
    bar('Something else that is long', 300, 152);
    render(<LongTitle title="Me" />);
    expect(again()).toBeNull();
  });
  it('is looked at when the bar gets its words', async () => {
    const head = bar('Home', 300, 152);
    render(<LongTitle title="When I can’t" />);
    expect(again()).toBeNull();
    await act(async () => {
      head.textContent = 'When I can’t';
      await new Promise((done) => setTimeout(done, 20));
    });
    expect(again()).toBe('When I can’t');
  });
});
