/** Around the pages: the five steps, who the visitor is, the driver's phone with its signal, and the customer's page. */
import { Component, Suspense, useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';

import { SCREENS } from '../src/manifest/pages.ts';
import { forgetLists, usePhone } from '../src/pages/driver/phone.ts';
import { hasSignal, rewind, setSignal } from './clock.ts';
import { CustomerPage, signOf } from './Customer.tsx';
import { forgetFiles, go, goBack, Icon, setState, useDemo } from './host.tsx';
import { opens, PARTS, STEPS, VISITORS, type Part, type Stage, type Step } from './stage.ts';
import titles from './titles.ts';
import { WORDS, type Words } from './words.ts';

const refOf = (path: string): string => path.split('/')[3] ?? '';
const LOOKS: Readonly<Record<Step, string>> = { plan: 'columns-2', order: 'route', hand: 'smartphone', signal: 'wifi-off', customer: 'store' };
const WHOSE: Readonly<Record<Step, Part>> = { plan: 'planner', order: 'planner', hand: 'driver', signal: 'driver', customer: 'customer' };
const NARROW = 1100;

/** A page that breaks says so, and the rest of the demo goes on. */
class Kept extends Component<{ words: Words; children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true };
  }
  override render(): ReactNode {
    return this.state.broken ? <Nothing words={this.props.words} /> : this.props.children;
  }
}
const Nothing = ({ words }: { words: Words }): ReactNode => (
  <div className="dk-empty" data-part="nothing">
    <b>{words.only}</b>
    <p>{words.onlyBody}</p>
    <button type="button" className="dk-btn is-secondary" onClick={goBack}>
      {words.back}
    </button>
  </div>
);

/** The five steps: what is done, what is next, and where each is done. */
function Card({ stage, words, folded, onFold, onBegin, onAgain }: { stage: Stage; words: Words; folded: boolean; onFold: () => void; onBegin: (step: Step) => void; onAgain: () => void }): ReactNode {
  const done = stage.done();
  const next = STEPS.find((one) => !done.has(one));
  const shown = folded ? STEPS.filter((one) => one === next) : STEPS;
  return (
    <section className={folded ? 'dm-card folded' : 'dm-card'} aria-label={words.steps}>
      <header>
        <h2>{words.steps}</h2>
        <span className="dm-count" aria-live="polite">
          {done.size}/{STEPS.length}
        </span>
        <button type="button" className="dm-fold" aria-expanded={!folded} aria-label={folded ? words.show : words.hide} onClick={onFold}>
          <Icon name={folded ? 'chevron-down' : 'chevron-up'} size={20} />
        </button>
      </header>
      {folded && next !== undefined ? null : <p>{next === undefined ? words.all : words.note}</p>}
      {shown.length === 0 ? null : (
        <ol>
          {shown.map((step) => {
            const [was, now] = [done.has(step), step === next];
            return (
              <li key={step} className={was ? 'was' : now ? 'now' : ''} {...(now ? { 'aria-current': 'step' as const } : {})}>
                <button type="button" onClick={() => onBegin(step)}>
                  <span className="dm-no">{was ? <Icon name="check" size={18} /> : STEPS.indexOf(step) + 1}</span>
                  <span className="dm-what">
                    {words.step[step]}
                    {was ? <small> · {words.done}</small> : null}
                  </span>
                  <Icon name={now ? 'arrow-right' : LOOKS[step]} size={20} />
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {done.size === 0 || (folded && next !== undefined) ? null : (
        <button type="button" className="dk-btn is-secondary" onClick={onAgain}>
          <Icon name="rotate-ccw" />
          {words.again}
        </button>
      )}
    </section>
  );
}

/** Sees what waits on the phone, which only the phone knows. */
function Watch({ stage }: { stage: Stage }): ReactNode {
  const { lines } = usePhone();
  useEffect(() => {
    if (hasSignal()) return;
    for (const { kind, op, state } of lines) if (kind === 'handover' && op.type === 'create' && (state === 'waiting' || state === 'sending')) stage.waits(op.key);
  }, [lines, stage]);
  return null;
}

function Signal({ words, on, onSwitch }: { words: Words; on: boolean; onSwitch: () => void }): ReactNode {
  return (
    <div className={on ? 'dm-signal' : 'dm-signal off'}>
      <button type="button" className="dk-btn is-secondary" aria-pressed={!on} onClick={onSwitch}>
        <Icon name={on ? 'wifi-off' : 'wifi'} />
        {on ? words.noSignal : words.signal}
      </button>
      {on ? null : <span role="status">{words.keeps}</span>}
    </div>
  );
}

export function App({ stage, pages }: { stage: Stage; pages: Readonly<Record<string, ComponentType>> }): ReactNode {
  const { part, path, locale, toasts, customer } = useDemo();
  const heard = useSyncExternalStore(stage.listen, () => stage.turn);
  const [turn, setTurn] = useState(0);
  const [on, setOn] = useState(hasSignal());
  const [wide, setWide] = useState(() => window.innerWidth >= NARROW);
  const [folded, setFolded] = useState(false);
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const words = WORDS[locale] ?? WORDS['en-US']!;

  useEffect(() => {
    document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
  }, [dark]);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale.startsWith('ar') ? 'rtl' : 'ltr';
  }, [locale]);
  useEffect(() => {
    const look = (): void => setWide(window.innerWidth >= NARROW);
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  }, []);
  useEffect(() => {
    const timer = setInterval(() => stage.tick(), 20_000);
    return () => clearInterval(timer);
  }, [stage]);

  const signal = (there: boolean): void => {
    if (there === hasSignal()) return;
    // The phone keeps what it read until now.
    stage.freeze(!there);
    setSignal(there);
    setOn(there);
  };
  const be = (next: Part, to = VISITORS[next].pages[0]!): void => {
    setState({ customer: null });
    go(to, { part: next });
  };
  const begin = (step: Step): void => {
    if (!wide) setFolded(true);
    be(WHOSE[step], step === 'order' ? `/add-ons/deliveries/deliveries-round/${String(stage.planned)}` : undefined);
  };
  const again = (tag = locale): void => {
    signal(true);
    forgetLists();
    // What the phone remembers of having kept: else it would say that it has lost it.
    localStorage.clear();
    forgetFiles();
    rewind();
    stage.begin(tag);
    setTurn((one) => one + 1);
    setState({ toasts: [], customer: null, locale: tag });
    setFolded(false);
    go(VISITORS.planner.pages[0]!, { part: 'planner', replace: true });
    window.scrollTo(0, 0);
  };
  // What is written in the shop's own rows is in the language it was added in. While nothing is done, it is added anew.
  const speak = (tag: string): void => (stage.done().size === 0 ? again(tag) : setState({ locale: tag }));

  /* ── whose page the customer's is ── */
  const coming = stage.toCome()[0];
  const [held, setHeld] = useState<string | null>(null);
  // Beside the driver's phone stands the page of whoever he dealt with last; on a page of its own, that of whoever is next.
  const looksAt = part === 'driver' ? stage.lastSeen() : (customer ?? held ?? (coming === undefined ? null : String(coming['id'])));
  useEffect(() => {
    // Whoever was next stays on show, so that their page is seen to change.
    setHeld(part === 'customer' ? (was) => was ?? looksAt : null);
  }, [part, looksAt]);
  const stop = stage.kernel.row('stops', looksAt) ?? stage.kernel.row('stops', stage.lastSeen())!;
  const sign = signOf(stop);
  const saw = useRef<string | null>(null);
  useEffect(() => {
    const now = part === 'customer' ? `${String(stop['id'])} ${sign}` : null;
    if (now !== null && saw.current !== null && saw.current !== now && saw.current.startsWith(`${String(stop['id'])} `)) stage.mark('customer');
    saw.current = now;
  }, [part, sign, stop, stage, heard]);
  const theirs = (
    <CustomerPage stop={stop} items={stage.kernel.tables['stop_items']!.filter((one) => one['stop_id'] === stop['id'])} shop={String(stage.kernel.tables['settings']![0]?.['business_name'] ?? '')} locale={locale} />
  );
  const open = ['planned', 'on_way'].includes(String(stop['state']));

  const { roles, pages: menu } = VISITORS[part];
  const Shown = pages[refOf(path)];
  const names = titles(locale);
  const titleOf = (ref: string): string => {
    const english = SCREENS.find((one) => one.ref === ref)?.title ?? ref;
    return names[english] ?? english;
  };
  const page = part === 'customer' ? null : (
    <Kept key={`${String(turn)} ${part} ${locale} ${path}`} words={words}>
      <Suspense fallback={<div className="dk-skeleton" style={{ height: 160 }} />}>{Shown === undefined || !opens(roles, path) ? <Nothing words={words} /> : <Shown />}</Suspense>
    </Kept>
  );
  return (
    <>
      <header className="dm-bar">
        <nav aria-label={words.as}>
          {PARTS.map((one) => (
            <button key={one} type="button" {...(one === part ? { 'aria-current': 'true' as const } : {})} onClick={() => be(one)}>
              {words.part[one]}
            </button>
          ))}
        </nav>
        <label className="dm-tongue">
          <span aria-hidden="true">{words.name}</span>
          <span aria-hidden="true">{locale.startsWith('zh') ? words.name.slice(0, 1) : locale.slice(0, 2).toUpperCase()}</span>
          <select aria-label={words.language} value={locale} onChange={(event) => speak(event.target.value)}>
            {Object.entries(WORDS).map(([tag, one]) => (
              <option key={tag} value={tag}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="dk-btn is-ghost" aria-label={dark ? words.light : words.dark} onClick={() => setDark(!dark)}>
          <Icon name={dark ? 'sun' : 'moon'} />
        </button>
      </header>
      <div className={`dm-frame is-${part}`}>
        <Card stage={stage} words={words} folded={folded} onFold={() => setFolded(!folded)} onBegin={begin} onAgain={() => again()} />
        {menu.length < 2 ? null : (
          <nav className="dm-menu" aria-label={names['Deliveries'] ?? 'Deliveries'}>
            {menu.map((one) => (
              <button key={one} type="button" {...(refOf(one) === refOf(path) ? { 'aria-current': 'page' as const } : {})} onClick={() => go(one)}>
                {titleOf(refOf(one))}
              </button>
            ))}
          </nav>
        )}
        <main>
          {part === 'driver' ? (
            <div className="dm-two">
              <div>
                <Signal words={words} on={on} onSwitch={() => signal(!on)} />
                <Watch key={turn} stage={stage} />
                <div className="dm-phone">{page}</div>
              </div>
              {wide ? (
                <aside aria-label={words.theirs}>
                  <p className="dm-label">{words.theirs}</p>
                  {theirs}
                </aside>
              ) : null}
            </div>
          ) : part === 'customer' ? (
            <div className="dm-theirs">
              <div className="dm-act">
                <span>{coming === undefined ? words.home : words.whose(String(stop['name']))}</span>
                {!on ? (
                  <button type="button" className="dk-btn is-primary" onClick={() => signal(true)}>
                    <Icon name="wifi" />
                    {words.signal}
                  </button>
                ) : open ? (
                  <button type="button" className="dk-btn is-primary" onClick={() => stage.drive(String(stop['id']))}>
                    <Icon name="truck" />
                    {stop['state'] === 'planned' ? words.onWay : words.atDoor}
                  </button>
                ) : coming === undefined ? null : (
                  <button type="button" className="dk-btn is-secondary" onClick={() => (setHeld(String(coming['id'])), setState({ customer: null }))}>
                    {words.another}
                  </button>
                )}
              </div>
              {theirs}
            </div>
          ) : (
            <>
              {part !== 'shop' || coming === undefined ? null : <p className="dm-label">{words.ask(String(coming['reference']))}</p>}
              {page}
            </>
          )}
        </main>
      </div>
      <div className="dm-toasts" role="status">
        {toasts.map((toast) => (
          <p key={toast.id} className={toast.variant === 'error' || toast.variant === 'danger' ? 'bad' : ''}>
            {toast.title}
          </p>
        ))}
      </div>
    </>
  );
}
