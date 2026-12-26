/** First the clock, then the bakery and its host, then the pages. */
import '@adminium/tokens/index.css';
import './demo.css';

import { createRoot } from 'react-dom/client';

import { setTheStage } from './clock.ts';

setTheStage();
// In a function, not awaited by this file itself: a part of the pages may ask for something that stands in here, and would then wait for it for ever.
async function open(): Promise<void> {
  const { hereZone } = await import('../src/shared/time.ts');
  const { Stage } = await import('./stage.ts');
  const { openHost } = await import('./host.tsx');
  const stage = new Stage(() => Date.now(), hereZone(), 'en-US');
  openHost(stage);
  const { App } = await import('./App.tsx');
  const { PAGES } = await import('./pages.ts');
  createRoot(document.getElementById('demo')!).render(<App stage={stage} pages={PAGES} />);
}
void open();
