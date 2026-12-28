/** First the clock, then the shop and its host, then the pages. */
import '@adminium/tokens/index.css';
import './demo.css';

import { createRoot } from 'react-dom/client';

import { setTheStage } from './clock.ts';

setTheStage();
// In a function, not awaited by this file itself: a part of the pages may ask for something that stands in here, and would then wait for it for ever.
async function open(): Promise<void> {
  const { Stage } = await import('./stage.ts');
  const { openHost, setState } = await import('./host.tsx');
  const { WORDS } = await import('./words.ts');
  const wanted = navigator.languages.flatMap((one) => Object.keys(WORDS).filter((tag) => tag === one || (tag.slice(0, 2) === one.slice(0, 2) && (tag.slice(0, 2) !== 'zh' || /TW|HK|Hant/.test(one) === (tag === 'zh-TW')))));
  const locale = wanted[0] ?? 'en-US';
  const stage = new Stage(() => Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone, locale);
  openHost(stage);
  // The link the office copies opens its customer's page.
  const asked = /^#customer-(\d+)$/.exec(window.location.hash)?.[1];
  setState({ locale, ...(asked === undefined ? {} : { part: 'customer' as const, customer: asked }) });
  const { App } = await import('./App.tsx');
  const { PAGES } = await import('./pages.ts');
  createRoot(document.getElementById('demo')!).render(<App stage={stage} pages={PAGES} />);
}
void open();
