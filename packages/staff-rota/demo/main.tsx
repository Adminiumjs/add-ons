/** First the clock, then the bakery and its host, then the pages. */
import '@adminium/tokens/index.css';
import './demo.css';

import { createRoot } from 'react-dom/client';

import { setTheStage } from './clock.ts';

setTheStage();
const { hereZone } = await import('../src/shared/time.ts');
const { Stage } = await import('./stage.ts');
const { openHost } = await import('./host.tsx');
const stage = new Stage(() => Date.now(), hereZone(), 'en-US');
openHost(stage);
const { App } = await import('./App.tsx');
const { PAGES } = await import('./pages.ts');
createRoot(document.getElementById('demo')!).render(<App stage={stage} pages={PAGES} />);
