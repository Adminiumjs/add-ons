/**
 * THE SAMPLE: what a fresh install can add, to see the list and a funnel with
 * something in them.
 *
 * Two pages in two languages: a live one in English, with its published copy,
 * and a draft in German that nobody has published yet. One funnel, "Open
 * day", whose step is the live page. No page names a form, a picture or
 * another add-on's row (none of those is there on a fresh install), and every
 * text is plain. Each page is a site document in the landing profile, with
 * no address of its own: the row's address is the page's.
 *
 * `scripts/sample.mjs` writes this to `seeds/pages.sample.json`;
 * `sample.test.ts` fails when the file is behind, and checks every page in it.
 */
export type Row = Record<string, unknown>;
export interface Bundle {
  format: 'adminium.sample/1';
  app: 'pages';
  tables: { ref: string; onlyIfEmpty?: true; rows: Row[] }[];
}

const ago = (duration: string): { '@ago': string } => ({ '@ago': duration });

/** The live page, in English: what strangers see, and what staff are working on, the same. */
export const OPEN_DAY = {
  v: 2,
  rev: 0,
  defaultLanguage: 'en-US',
  languages: ['en-US'],
  pages: [
    {
      id: 'page',
      title: 'page.title',
      description: 'page.description',
      sections: [
        {
          id: 'hero',
          kind: 'section',
          children: [
            { id: 'hero-1', kind: 'text', as: 'heading', level: 1, text: 'b.hero.heading' },
            { id: 'hero-2', kind: 'text', as: 'paragraph', text: 'b.hero.text' },
          ],
          style: { padding: 'xl' },
        },
        {
          id: 'features',
          kind: 'section',
          children: [
            {
              id: 'features-1',
              kind: 'grid',
              style: { columns: 3, gap: 'l' },
              tablet: { columns: 2 },
              phone: { columns: 1 },
              children: [
                {
                  id: 'features-5',
                  kind: 'stack',
                  style: { gap: 's' },
                  children: [
                    { id: 'features-2', kind: 'icon', icon: 'volume-x' },
                    { id: 'features-3', kind: 'text', as: 'heading', level: 2, text: 'b.features.items.0.heading' },
                    { id: 'features-4', kind: 'text', as: 'paragraph', text: 'b.features.items.0.text' },
                  ],
                },
                {
                  id: 'features-9',
                  kind: 'stack',
                  style: { gap: 's' },
                  children: [
                    { id: 'features-6', kind: 'icon', icon: 'move' },
                    { id: 'features-7', kind: 'text', as: 'heading', level: 2, text: 'b.features.items.1.heading' },
                    { id: 'features-8', kind: 'text', as: 'paragraph', text: 'b.features.items.1.text' },
                  ],
                },
                {
                  id: 'features-13',
                  kind: 'stack',
                  style: { gap: 's' },
                  children: [
                    { id: 'features-10', kind: 'icon', icon: 'calendar' },
                    { id: 'features-11', kind: 'text', as: 'heading', level: 2, text: 'b.features.items.2.heading' },
                    { id: 'features-12', kind: 'text', as: 'paragraph', text: 'b.features.items.2.text' },
                  ],
                },
              ],
            },
          ],
          style: { background: 'surface' },
        },
        {
          id: 'questions',
          kind: 'section',
          children: [
            { id: 'questions-1', kind: 'text', as: 'heading', level: 2, text: 'b.questions.title' },
            { id: 'questions-2', kind: 'disclosure', summary: 'b.questions.items.0.question', children: [{ id: 'questions-3', kind: 'text', as: 'paragraph', text: 'b.questions.items.0.answer' }] },
            { id: 'questions-4', kind: 'disclosure', summary: 'b.questions.items.1.question', children: [{ id: 'questions-5', kind: 'text', as: 'paragraph', text: 'b.questions.items.1.answer' }] },
          ],
        },
      ],
    },
  ],
  words: {
    'en-US': {
      'b.hero.heading': 'Open day at our showroom',
      'b.hero.text': 'Thursday 18 September, 10:00 to 19:00. Sit in the new booths, try the desks, and talk to the people who fit them.',
      'b.features.items.0.heading': 'Quieter floors',
      'b.features.items.0.text': 'Booths that cut the noise of a busy floor by half.',
      'b.features.items.1.heading': 'Desks that move',
      'b.features.items.1.text': 'Sit or stand, at the touch of a key.',
      'b.features.items.2.heading': 'Fitted in a weekend',
      'b.features.items.2.text': 'We work while your office is closed.',
      'b.questions.title': 'Questions and answers',
      'b.questions.items.0.question': 'Is there parking?',
      'b.questions.items.0.answer': 'Yes, 20 spaces behind the showroom.',
      'b.questions.items.1.question': 'Can I bring my team?',
      'b.questions.items.1.answer': 'Yes, up to eight people.',
      'page.title': 'Showroom open day',
      'page.description': 'Thursday 18 September, 10:00 to 19:00. Try the new booths and desks in our showroom.',
    },
  },
};

/** The draft, in German: a spring offer nobody has published yet. */
export const SPRING_OFFER = {
  v: 2,
  rev: 0,
  defaultLanguage: 'de-DE',
  languages: ['de-DE'],
  pages: [
    {
      id: 'page',
      title: 'page.title',
      description: 'page.description',
      sections: [
        {
          id: 'hero',
          kind: 'section',
          children: [
            { id: 'hero-1', kind: 'text', as: 'heading', level: 1, text: 'b.hero.heading' },
            { id: 'hero-2', kind: 'text', as: 'paragraph', text: 'b.hero.text' },
          ],
          style: { padding: 'xl' },
        },
        { id: 'text', kind: 'section', children: [{ id: 'text-1', kind: 'text', as: 'paragraph', text: 'b.text.text' }] },
      ],
    },
  ],
  words: {
    'de-DE': {
      'b.hero.heading': 'Ruhige Kabinen für Großraumbüros',
      'b.hero.text': 'Jede Kabine bietet Platz für zwei, passt durch eine normale Tür und steht in einem Tag.',
      'b.text.text': 'Besuchen Sie uns und sehen Sie, wie eine Kabine in Ihrem Büro stehen würde.',
      'page.title': 'Schallschutzkabinen im Frühling',
      'page.description': 'Kabinen für Großraumbüros, in einem Tag aufgestellt.',
    },
  },
};

const PAGES: Row[] = [
  { '@label': 'page:open-day', name: 'Showroom open day', slug: 'open-day', state: 'live', language: 'en-US', draft: OPEN_DAY, published: OPEN_DAY, published_at: ago('P12D') },
  { '@label': 'page:spring', name: 'Frühlingsangebot', slug: 'fruehlingsangebot', state: 'draft', language: 'de-DE', draft: SPRING_OFFER, published: null, published_at: null },
];

const FUNNELS: Row[] = [{ '@label': 'funnel:open-day', name: 'Open day', steps: [{ kind: 'page', key: { '@ref': 'page:open-day' } }], rule_id: null }];

export function buildSample(): Bundle {
  return {
    format: 'adminium.sample/1',
    app: 'pages',
    tables: [
      { ref: 'pages', rows: PAGES },
      { ref: 'funnels', rows: FUNNELS },
    ],
  };
}
