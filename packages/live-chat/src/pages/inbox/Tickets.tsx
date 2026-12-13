/**
 * A CHAT AND A SUPPORT DESK: "Make a ticket", "Add to a ticket", "Hand
 * over", the close that tells the visitor the chat was passed on, and the
 * ticket's block in the side rail.
 *
 * Adminium's desk makes and changes the ticket; these only ask it.
 *
 * - Make a ticket: the app it goes to (asked only when two or more take
 *   chats), a subject (the chat's first words, to change), a topic, none
 *   chosen. The visitor's address is not confirmed: the ticket is nobody's
 *   customer, and replies are not e-mailed until it is.
 * - Add to a ticket: an empty search (nothing the chat holds fills it),
 *   nothing chosen. The chat's address shows, "Not confirmed", and each
 *   ticket says whether its address is the same, which proves nothing.
 *   Adding the chat changes neither who the ticket belongs to nor where its
 *   mail goes.
 * - Hand over: the colleagues who may answer the chat, by name, nobody
 *   chosen and nobody's load counted.
 * - Close, on a chat that is a ticket now: the visitor may be told "We've
 *   passed this to our support team".
 * - The rail: the ticket (followed through a merge), gone, or one the person
 *   may not open; whether its address was confirmed; how many lines it keeps.
 */
import { useEffect, useState, type ReactNode } from 'react';

import { Alert, Button, Dialog, DialogBody, DialogFooter, DialogHeader, SearchInput, Spinner, type AddOnTranslate } from '../shared/host.ts';
import { chatRoutes, refusalOf, type ChatPerson, type ChatTarget, type TicketCandidate, type TicketLink } from '../shared/chat.ts';
import { MicroTitle, SmallIcon } from '../shared/parts.tsx';
import { Segs } from '../shared/Segs.tsx';

/** A ticket's name in a line: its code, else "the ticket". */
export const ticketName = (t: AddOnTranslate, code: string | null): string => (code === null ? t('rail.ticket.noCode', 'A ticket') : t('rail.ticket.code', 'Ticket {code}', { code }));

/** The words a desk's refusal is told with. */
export function ticketRefusal(t: AddOnTranslate, caught: unknown): string | null {
  const said = refusalOf(caught);
  if (said.reason === 'not-open') return t('thread.add.notOpen', 'That ticket is no longer open.');
  if (said.reason === 'gone') return t('thread.add.gone', 'That ticket is gone.');
  if (said.reason === 'already') return t('thread.ticket.already', 'Someone else linked this chat at the same time.');
  if (said.reason === 'not-desk-agent') return t('thread.ticket.notAgent', 'Only an agent of the support desk makes tickets from chats.');
  if (said.reason === 'not-a-colleague') return t('thread.hand.notColleague', 'That person may not answer this chat.');
  return null;
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }): ReactNode {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-bold">
        {label}
      </label>
      {children}
    </div>
  );
}

/** One choice of a list: a radio and what it names, drawn as chosen while it is. */
function Choice({ name, on, onPick, children }: { name: string; on: boolean; onPick: () => void; children: ReactNode }): ReactNode {
  const radio = <input type="radio" name={name} checked={on} onChange={onPick} className="mt-1" />;
  return on ? (
    <label className="flex items-start gap-2.5 rounded-[10px] border border-accent bg-accent-soft px-3 py-2.5">
      {radio}
      {children}
    </label>
  ) : (
    <label className="flex items-start gap-2.5 rounded-[10px] border border-border bg-surface px-3 py-2.5">
      {radio}
      {children}
    </label>
  );
}

export function MakeTicketDialog({
  t,
  open,
  targets,
  subject,
  onClose,
  onMake,
}: {
  t: AddOnTranslate;
  open: boolean;
  targets: readonly ChatTarget[];
  subject: string;
  onClose: () => void;
  onMake: (input: { app: string; subject: string; topicId: string | null }) => Promise<void>;
}): ReactNode {
  const desks = targets.filter((one) => one.kind === 'ticket' && one.canMake);
  const [app, setApp] = useState('');
  const [words, setWords] = useState(subject);
  const [topic, setTopic] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setApp((desks.find((one) => one.chosen) ?? desks[0])?.app ?? '');
    setWords(subject);
    setTopic('');
    setError('');
  }, [open, subject]); // eslint-disable-line react-hooks/exhaustive-deps -- reset each time the dialog opens
  const desk = desks.find((one) => one.app === app);

  const make = async (): Promise<void> => {
    if (words.trim() === '') {
      setError(t('thread.ticket.needSubject', 'Write a subject first.'));
      return;
    }
    setBusy(true);
    try {
      await onMake({ app, subject: words.trim(), topicId: topic === '' ? null : topic });
    } catch (caught) {
      setError(ticketRefusal(t, caught) ?? t('thread.failed', 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())} size="md">
      <DialogHeader title={t('thread.ticket.title', 'Make a ticket')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <div className="flex flex-col gap-3.5 text-[13px]">
          {desks.length > 1 ? (
            <Field id="chat-ticket-app" label={t('thread.ticket.app', 'Make it in')}>
              <select id="chat-ticket-app" value={app} onChange={(event) => setApp(event.target.value)} className="h-10 rounded-[10px] border border-border-strong bg-surface px-3 text-[13px] text-fg">
                {desks.map((one) => (
                  <option key={one.app} value={one.app}>
                    {one.appName}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field id="chat-ticket-subject" label={t('thread.ticket.subject', 'Subject')}>
            <input id="chat-ticket-subject" dir="auto" maxLength={300} value={words} onChange={(event) => setWords(event.target.value)} className="h-10 rounded-[10px] border border-border-strong bg-surface px-3 text-[13px] text-fg" />
          </Field>
          {desk === undefined || desk.topics.length === 0 ? null : (
            <Field id="chat-ticket-topic" label={t('thread.ticket.topic', 'Topic')}>
              <select id="chat-ticket-topic" value={topic} onChange={(event) => setTopic(event.target.value)} className="h-10 rounded-[10px] border border-border-strong bg-surface px-3 text-[13px] text-fg">
                <option value="">{t('thread.ticket.noTopic', 'No topic')}</option>
                {desk.topics.map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.name === '' ? one.id : one.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <p className="m-0 flex items-start gap-2 text-[12.5px] leading-normal text-fg-muted">
            <span className="inline-flex pt-0.5 text-info">
              <SmallIcon name="info" />
            </span>
            <span>{t('thread.ticket.unconfirmed', 'The visitor’s address isn’t confirmed. The ticket isn’t linked to a customer, and replies aren’t e-mailed until it is confirmed.')}</span>
          </p>
          {error === '' ? null : (
            <p role="alert" className="m-0 text-[12.5px] text-danger">
              {error}
            </p>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button variant="primary" loading={busy} disabled={desk === undefined} onClick={() => void make()}>
          {t('thread.ticket.make', 'Make the ticket')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

export function AddToTicketDialog({
  t,
  open,
  targets,
  conversationId,
  email,
  onClose,
  onAdd,
}: {
  t: AddOnTranslate;
  open: boolean;
  targets: readonly ChatTarget[];
  conversationId: string;
  email: string | null;
  onClose: () => void;
  onAdd: (input: { app: string; ticketId: string }) => Promise<void>;
}): ReactNode {
  const desks = targets.filter((one) => one.kind === 'ticket' && one.canAdd);
  const [app, setApp] = useState('');
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<readonly TicketCandidate[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    if (!open) return;
    setApp((desks.find((one) => one.chosen) ?? desks[0])?.app ?? '');
    setTyped('');
    setFound(null);
    setPicked(null);
    setError('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- reset each time the dialog opens

  // The search, a moment after the person stops typing: nothing is searched under two characters.
  useEffect(() => {
    if (!open || app === '') return;
    if ([...typed.trim()].length < 2) {
      setFound(null);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      setSearching(true);
      chatRoutes.tickets({ app, q: typed.trim(), conversation: conversationId }).then(
        (list) => {
          if (!live) return;
          setFound(list);
          setPicked((was) => (list.some((one) => one.ticketId === was) ? was : null));
          setSearching(false);
        },
        () => {
          if (live) setSearching(false);
        },
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [open, app, typed, conversationId]);

  const chosen = found?.find((one) => one.ticketId === picked) ?? null;

  const add = async (): Promise<void> => {
    if (chosen === null) return;
    setBusy(true);
    try {
      await onAdd({ app, ticketId: chosen.ticketId });
    } catch (caught) {
      setError(ticketRefusal(t, caught) ?? t('thread.failed', 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())} size="lg">
      <DialogHeader title={t('thread.add.title', 'Add to a ticket')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <div className="flex flex-col gap-3.5 text-[13px]">
          {desks.length > 1 ? (
            <Field id="chat-add-app" label={t('thread.add.app', 'Search the tickets of')}>
              <select id="chat-add-app" value={app} onChange={(event) => setApp(event.target.value)} className="h-10 rounded-[10px] border border-border-strong bg-surface px-3 text-[13px] text-fg">
                {desks.map((one) => (
                  <option key={one.app} value={one.app}>
                    {one.appName}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <p className="m-0 text-[12.5px] text-fg-muted">
            {email === null ? (
              t('thread.add.chatNoAddress', 'This chat left no e-mail address.')
            ) : (
              <>
                <Segs text={t('thread.add.chatAddress', 'This chat: {email}', { email })} /> <span className="font-semibold">{t('thread.add.notConfirmed', 'Not confirmed')}</span>
              </>
            )}
          </p>
          <SearchInput value={typed} onChange={(event) => setTyped(event.target.value)} placeholder={t('thread.add.search', 'Search open tickets by code, subject or name')} aria-label={t('thread.add.search', 'Search open tickets by code, subject or name')} autoFocus />
          {found === null ? (
            <p className="m-0 text-[12.5px] text-fg-subtle">{t('thread.add.hint', 'Type at least two characters.')}</p>
          ) : searching ? (
            <Spinner label={t('shared.loading', 'Loading')} />
          ) : found.length === 0 ? (
            <p className="m-0 text-[12.5px] text-fg-subtle">{t('thread.add.none', 'No open ticket matches.')}</p>
          ) : (
            <div role="radiogroup" aria-label={t('thread.add.title', 'Add to a ticket')} className="flex flex-col gap-1.5 overflow-auto">
              {found.map((one) => (
                <Choice key={one.ticketId} name="chat-add-ticket" on={picked === one.ticketId} onPick={() => setPicked(one.ticketId)}>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2">
                      {one.code === null ? null : <span className="font-mono text-[12.5px] font-bold text-accent">{one.code}</span>}
                      <bdi className="min-w-0 truncate font-bold">{one.subject}</bdi>
                    </span>
                    <span className="text-[12.5px] text-fg-muted">
                      <bdi>{[one.name, one.email].filter((part) => part !== null && part !== '').join(' · ')}</bdi>
                    </span>
                    {one.last === null || one.last.body === '' ? null : (
                      <span dir="auto" className="text-[12.5px] text-fg-subtle">
                        <Segs text={one.last.body} />
                      </span>
                    )}
                  </span>
                </Choice>
              ))}
            </div>
          )}
          {chosen === null ? null : (
            <Alert
              tone={chosen.sameAddress ? 'info' : 'warn'}
              title={chosen.sameAddress ? t('thread.add.same', 'Same address as this chat. The same words prove nothing: check before you add.') : t('thread.add.different', 'Not the address this chat left, or one you can’t see.')}
            />
          )}
          <p className="m-0 text-[12.5px] text-fg-muted">{t('thread.add.stays', 'Adding the chat doesn’t change who this ticket belongs to or where its mail goes.')}</p>
          {error === '' ? null : (
            <p role="alert" className="m-0 text-[12.5px] text-danger">
              {error}
            </p>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button variant="primary" loading={busy} disabled={chosen === null} onClick={() => void add()}>
          {t('thread.add.add', 'Add the chat')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

export function HandDialog({ t, open, conversationId, onClose, onHand }: { t: AddOnTranslate; open: boolean; conversationId: string; onClose: () => void; onHand: (to: ChatPerson) => Promise<void> }): ReactNode {
  const [people, setPeople] = useState<readonly ChatPerson[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setPeople(null);
    setPicked(null);
    setError('');
    let live = true;
    chatRoutes.people(conversationId).then(
      (found) => live && setPeople(found),
      () => live && setPeople([]),
    );
    return () => {
      live = false;
    };
  }, [open, conversationId]);
  const chosen = people?.find((one) => one.id === picked) ?? null;

  const hand = async (): Promise<void> => {
    if (chosen === null) return;
    setBusy(true);
    try {
      await onHand(chosen);
    } catch (caught) {
      setError(ticketRefusal(t, caught) ?? t('thread.failed', 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())} size="sm">
      <DialogHeader title={t('thread.hand.title', 'Hand over this chat')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <div className="flex flex-col gap-3 text-[13px]">
          <p className="m-0 text-[12.5px] text-fg-muted">{t('thread.hand.text', 'Pick who answers it now. They’re told.')}</p>
          {people === null ? (
            <Spinner label={t('shared.loading', 'Loading')} />
          ) : people.length === 0 ? (
            <p className="m-0 text-[12.5px] text-fg-subtle">{t('thread.hand.none', 'Nobody else may answer this chat.')}</p>
          ) : (
            <div role="radiogroup" aria-label={t('thread.hand.title', 'Hand over this chat')} className="flex flex-col gap-1.5 overflow-auto">
              {people.map((one) => (
                <Choice key={one.id} name="chat-hand-to" on={picked === one.id} onPick={() => setPicked(one.id)}>
                  <bdi className="font-bold">{one.name}</bdi>
                </Choice>
              ))}
            </div>
          )}
          {error === '' ? null : (
            <p role="alert" className="m-0 text-[12.5px] text-danger">
              {error}
            </p>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button variant="primary" loading={busy} disabled={chosen === null} onClick={() => void hand()}>
          {chosen === null ? t('thread.hand.go', 'Hand over') : t('thread.hand.pick', 'Hand to {name}', { name: chosen.firstName || chosen.name })}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

export function CloseDialog({ t, open, onClose, onConfirm }: { t: AddOnTranslate; open: boolean; onClose: () => void; onConfirm: (passedOn: boolean) => Promise<void> }): ReactNode {
  const [passedOn, setPassedOn] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setPassedOn(true);
  }, [open]);
  const close = async (): Promise<void> => {
    setBusy(true);
    try {
      await onConfirm(passedOn);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())} size="sm">
      <DialogHeader title={t('thread.closeTicket.title', 'Close this chat')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" checked={passedOn} onChange={(event) => setPassedOn(event.target.checked)} className="mt-1" />
          <span>{t('thread.closeTicket.passedOn', 'Tell the visitor “We’ve passed this to our support team.”')}</span>
        </label>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button variant="primary" loading={busy} onClick={() => void close()}>
          {t('thread.close', 'Close chat')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** The ticket a chat is linked to, in the side rail; nothing while it is linked to none. */
export function TicketBlock({ t, link }: { t: AddOnTranslate; link: TicketLink | null }): ReactNode {
  if (link === null) return null;
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      <MicroTitle>{t('rail.ticket.title', 'Ticket')}</MicroTitle>
      {link.state === 'gone' ? (
        <span className="text-[12.5px] text-fg-muted">{t('rail.ticket.gone', 'The ticket is gone.')}</span>
      ) : link.state === 'no-access' ? (
        <span className="text-[12.5px] text-fg-muted">{t('rail.ticket.noAccess', 'Linked to a ticket you can’t open.')}</span>
      ) : (
        <div className="flex flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12.5px] font-bold text-accent">{ticketName(t, link.code)}</span>
            {link.mergedFrom === null ? null : <span className="text-[11.5px] text-fg-subtle">{t('rail.ticket.merged', 'Merged into this ticket')}</span>}
          </span>
          <bdi className="text-[12.5px]">{link.subject}</bdi>
          {link.addressState === 'confirmed' ? null : <span className="text-[12.5px] text-warn">{t('rail.ticket.unconfirmed', 'Address not confirmed: replies aren’t e-mailed.')}</span>}
          <span className="text-[11.5px] text-fg-subtle">{t('rail.ticket.lines', '{count, plural, one {# line kept on the ticket} other {# lines kept on the ticket}}', { count: link.lines })}</span>
        </div>
      )}
    </div>
  );
}
