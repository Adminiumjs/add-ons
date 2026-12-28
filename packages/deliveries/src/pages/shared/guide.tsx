/**
 * THE WAY TO THE GUIDES: a link that opens beside the page, to the guide of
 * the very version that is running, in the reader's language where there is
 * one. The version is the package's own, so the release's version step sets
 * it. Without a signal there is no link: it would open an empty tab.
 */
import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';

import { version } from '../../../package.json';
import { lucideByName, useLocaleTag, type AddOnTranslate } from './host.ts';

/** The guides there are, each with the languages it is written in beside English. */
export const GUIDES = {
  office: { file: 'README.md', languages: ['de-DE'] },
  driver: { file: 'driving.md', languages: ['de-DE', 'da-DK', 'fr-FR', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] },
} as const satisfies Record<string, { file: string; languages: readonly string[] }>;
export type Guide = keyof typeof GUIDES;

/** The guide's address, and the language it is in there. */
export function guideAt(guide: Guide, locale: string, release: string = version): { href: string; language: string } {
  const { file, languages }: { file: string; languages: readonly string[] } = GUIDES[guide];
  const tag = locale.split('-u-')[0]!;
  const language = languages.find((one) => one === tag) ?? languages.find((one) => one.split('-')[0] === tag.split('-')[0]) ?? 'en-US';
  return { href: `https://github.com/Adminiumjs/add-ons/blob/v${release}/packages/deliveries/docs/${language === 'en-US' ? '' : `${language}/`}${file}`, language };
}

const listen = (heard: () => void): (() => void) => {
  window.addEventListener('online', heard);
  window.addEventListener('offline', heard);
  return () => {
    window.removeEventListener('online', heard);
    window.removeEventListener('offline', heard);
  };
};
const useSignal = (): boolean => useSyncExternalStore(listen, () => navigator.onLine !== false);

const PLAIN: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, color: 'inherit', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 };

/** `held` where something still waits on this phone: then nothing leads away from the page. */
export function GuideLink({ t, guide, held = false }: { t: AddOnTranslate; guide: Guide; held?: boolean }): ReactNode {
  const locale = useLocaleTag();
  const signal = useSignal();
  if (!signal || held) return null;
  const { href, language } = guideAt(guide, locale);
  const Book = lucideByName('book-open') as (props: { size?: number; 'aria-hidden'?: boolean }) => ReactNode;
  const words = guide !== 'office' ? t('shared.guide.staff', 'How this works') : language === 'en-US' && !locale.startsWith('en') ? t('shared.guide.english', 'How to use it (in English)') : t('shared.guide', 'How to use it');
  return (
    <p className="print:hidden" data-part="guide" style={{ margin: 0 }}>
      <a href={href} hrefLang={language} target="_blank" rel="noopener noreferrer" style={PLAIN}>
        <Book size={18} aria-hidden />
        <span>
          {words}
          <span className="sr-only"> ({t('shared.guide.beside', 'opens in a new tab')})</span>
        </span>
      </a>
    </p>
  );
}
