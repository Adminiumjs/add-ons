/** What people who speak for the staff ask before a clock comes in, and what is true of this one. Read here: no page of anybody else is opened. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';

export const Council = ({ t, years }: { t: AddOnTranslate; years: number }): ReactNode => (
  <details>
    <summary>{t('setup.council.ask', 'What they usually ask')}</summary>
    <ul>
      <li>{t('setup.council.what', 'What is kept? Names, shifts, when somebody came and went, breaks, and the days somebody is away. Not why they are away, not where they were, and no picture.')}</li>
      <li>{t('setup.council.who', 'Who sees it? Colleagues see who works when. Hours are seen by the person, the lead of the place, planners and the pay office.')}</li>
      <li>{t('setup.council.change', 'Can hours be changed quietly? No. What stood there before stays, with who changed it and why, and the person sees it.')}</li>
      <li>{t('setup.council.long', '{years, plural, one {How long is it kept? # year at least; you set the number.} other {How long is it kept? # years at least; you set the number.}}', { years })}</li>
      <li>{t('setup.council.compare', 'Are people compared? No. There is no list of who is late most often.')}</li>
    </ul>
  </details>
);
