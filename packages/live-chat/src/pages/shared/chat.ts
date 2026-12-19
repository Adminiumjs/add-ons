/**
 * ADMINIUM'S CHAT ROUTES, AS THESE PAGES CALL THEM.
 *
 * Adminium alone writes a conversation, its messages and its choices: a page
 * never saves one of those rows itself. It asks one of these routes, which
 * check the person's own grants and write through the chat's store, so the
 * visitor's window and every open inbox hear it.
 *
 *   GET  conversations/:id/presence  on the page or left, and whether a reply is mailed
 *   POST conversations/:id/take      it is mine to answer (`force` takes it from a colleague)
 *   POST conversations/:id/reply     a reply, mailed when the visitor left
 *   POST conversations/:id/close     closed
 *   POST conversations/:id/reopen    open again, mine
 *   POST conversations/:id/enquiry   "Make an enquiry": a row in the table an app opens to the chat
 *   POST conversations/:id/draft     "Draft with Milo": words to read, never sent
 *   POST conversations/:id/ticket    "Make a ticket": a ticket in an app's support desk
 *   POST conversations/:id/add       "Add to a ticket": the chat's lines on an open ticket
 *   GET  conversations/:id/link      the ticket the chat is linked to, as it stands now
 *   POST conversations/:id/hand      "Hand over": the chat is a colleague's now
 *   GET  conversations/:id/people    the colleagues who may answer it
 *   GET  targets                     the apps a chat may become a row of
 *   GET  tickets                     open tickets an "Add to a ticket" search finds
 *   GET  inbox                       a page of the inbox, its order and its counts
 *   GET  holidays                    the holiday sets the hours may close on
 *   GET  available / POST available  my "Available" switch, and who is there to answer
 *
 * An Adminium older than the ticket routes answers them 404: the page then
 * shows what it showed before (an enquiry, the inbox read in the page).
 *   GET  pause / POST resume         new chats paused by the breaker, and opened again
 *   GET  ai / POST ai/try            what the automatic answers can do here, and "Try a question"
 *
 * Every answer is `{ data }`; a refusal throws the host's `ApiError` with its
 * status, its code and its details (`reason`, and `by` for a chat someone
 * else is answering).
 */
import { ADD_ON } from './paths.ts';
import { api } from './host.ts';

const BASE = `/api/v1/chat/${ADD_ON}`;
const conversation = (id: string, act: string): string => `${BASE}/conversations/${encodeURIComponent(id)}/${act}`;

/** A colleague, as Adminium names them. */
export interface ChatPerson {
  id: string;
  name: string;
  firstName: string;
  initials: string;
}

/** Where a conversation stands, as an act answers it. Never what the visitor typed: the page reads the row. */
export interface ConversationView {
  id: string;
  state: 'bot' | 'waiting' | 'open' | 'closed';
  outsideHours: boolean;
  takenBy: ChatPerson | null;
  takenAt: string | null;
  lastVisitorAt: string | null;
  lastStaffAt: string | null;
  closedAt: string | null;
  became: { table: string; key: string } | null;
}

/**
 * Why a reply was not mailed: no public address, no mail server, today's
 * three used, no address left, a sample chat, a found person not told yet,
 * or a ticket whose address nobody confirmed.
 */
export const MAIL_REASONS = ['no-public-origin', 'no-mail-server', 'cap', 'no-email', 'sample', 'not-told', 'unconfirmed'] as const;
export type MailReason = (typeof MAIL_REASONS)[number];

export interface Presence {
  presence: 'on-page' | 'left';
  lastVisitorAt: string | null;
  outsideHours: boolean;
  mail: { ready: boolean; reason: MailReason | null; used: number; max: number };
  conversation: ConversationView;
}

export interface Replied {
  message: { id: string; kind: string; body: string; event: string | null; authorId: string | null; drafted: boolean; sentAt: string; mailedAt: string | null };
  conversation: ConversationView;
  presence: 'on-page' | 'left';
  mailed: boolean;
  reason: MailReason | null;
}

export interface Enquired {
  became: { connectionId: string; tableId: string; table: string; key: string };
  conversation: ConversationView;
}

/** What the automatic answers can do on this server, today's tokens, and the sentence shown beside the switch. */
export interface AiState {
  usable: boolean;
  refusal: 'no-provider' | 'network-disabled' | 'off-here' | null;
  service: { provider: string; name: string } | null;
  notice: string | null;
  today: { day: string; spent: number; reserved: number; limit: number };
}

export interface Tried {
  answerRef: string | null;
  outcome: 'answered' | 'hand-over' | 'error' | 'budget' | 'cap' | 'off';
  tokensIn: number;
  tokensOut: number;
}

/** One app a chat may become a row of: a ticket in its support desk, or a row of the table it opens to the chat. */
export interface ChatTarget {
  app: string;
  appName: string;
  kind: 'ticket' | 'row';
  label: string;
  connectionId: string;
  tableId: string;
  chosen: boolean;
  canMake: boolean;
  canAdd: boolean;
  topics: readonly { id: string; name: string; teamId: string | null }[];
}

/** A ticket made from a chat, or the one it was added to. */
export interface MadeTicket {
  ticket: { connectionId: string; tableId: string; ticketId: string; code: string | null; lines: number };
  conversation: ConversationView;
}

/** The ticket a chat is linked to, as it stands now. */
export type TicketLink =
  | { state: 'here'; connectionId: string; tableId: string; ticketId: string; code: string | null; subject: string; ticketState: string; addressState: string; mergedFrom: string | null; lines: number }
  | { state: 'gone' }
  | { state: 'no-access' };

/** An open ticket a search found. */
export interface TicketCandidate {
  ticketId: string;
  code: string | null;
  subject: string;
  name: string | null;
  email: string | null;
  sameAddress: boolean;
  state: string;
  teamId: string | null;
  updatedAt: string | null;
  last: { side: string; body: string; at: string | null } | null;
}

/** One page of the inbox, as Adminium orders and counts it. */
export interface InboxPage {
  ids: readonly string[];
  total: number;
  hasMore: boolean;
  counts: { waiting: number; mine: number; all: number };
}

/** The holiday sets Holiday Calendars holds, and the one the hours close on. */
export interface Holidays {
  installed: boolean;
  sets: readonly { set: string; country: string; region: string | null; next: { day: string; name: string } | null }[];
  chosen: string | null;
}

/** One colleague whose "Available" switch is on, and whether they are at a dashboard now. */
export interface HerePerson extends ChatPerson {
  here: boolean;
}

/** My own switch, who else is switched on, whether anyone is there, and whether the website shows it. */
export interface Availability {
  mine: { available: boolean; here: boolean };
  people: readonly HerePerson[];
  someone: boolean;
  needsSomeone: boolean;
}

/** An availability answer as read: null when it does not have the shape. */
function availabilityOf(read: unknown): Availability | null {
  if (typeof read !== 'object' || read === null) return null;
  const one = read as Partial<Availability>;
  if (typeof one.mine !== 'object' || one.mine === null || !Array.isArray(one.people)) return null;
  return { mine: { available: one.mine.available === true, here: one.mine.here === true }, people: one.people, someone: one.someone === true, needsSomeone: one.needsSomeone === true };
}

const data = <T,>(reply: unknown): T => (reply as { data: T }).data;
const query = (params: Record<string, string | number | undefined>): string => {
  const pairs = Object.entries(params).filter((pair): pair is [string, string | number] => pair[1] !== undefined && pair[1] !== '');
  return pairs.length === 0 ? '' : `?${pairs.map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`).join('&')}`;
};

/** Null when this Adminium has no such route yet (an older one answers 404). */
async function orNone<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (caught) {
    if (refusalOf(caught).status === 404) return null;
    throw caught;
  }
}

export const chatRoutes = {
  presence: async (id: string): Promise<Presence> => data<Presence>(await api.get(conversation(id, 'presence'))),
  take: async (id: string, force = false): Promise<ConversationView> => data<ConversationView>(await api.post(conversation(id, 'take'), force ? { force: true } : {})),
  reply: async (id: string, body: string, drafted: boolean): Promise<Replied> => data<Replied>(await api.post(conversation(id, 'reply'), { body, ...(drafted ? { drafted: true } : {}) })),
  close: async (id: string, passedOn = false): Promise<ConversationView> => data<ConversationView>(await api.post(conversation(id, 'close'), passedOn ? { passedOn: true } : {})),
  reopen: async (id: string): Promise<ConversationView> => data<ConversationView>(await api.post(conversation(id, 'reopen'), {})),
  enquiry: async (id: string, app?: string): Promise<Enquired> => data<Enquired>(await api.post(conversation(id, 'enquiry'), app === undefined ? {} : { app })),
  ticket: async (id: string, input: { app: string; subject: string; topicId: string | null }): Promise<MadeTicket> => data<MadeTicket>(await api.post(conversation(id, 'ticket'), input)),
  addTo: async (id: string, input: { app: string; ticketId: string }): Promise<MadeTicket> => data<MadeTicket>(await api.post(conversation(id, 'add'), input)),
  hand: async (id: string, to: string): Promise<ConversationView> => data<ConversationView>(await api.post(conversation(id, 'hand'), { to })),
  people: async (id: string): Promise<readonly ChatPerson[]> => data<{ people?: ChatPerson[] } | undefined>(await api.get(conversation(id, 'people')))?.people ?? [],
  /** The apps a chat may become a row of; null on an Adminium without the route. */
  targets: async (id?: string): Promise<{ targets: readonly ChatTarget[]; subject: string } | null> =>
    orNone(async () => {
      const read = data<{ targets?: unknown; subject?: unknown } | undefined>(await api.get(`${BASE}/targets${query({ conversation: id })}`));
      return Array.isArray(read?.targets) ? { targets: read.targets as ChatTarget[], subject: typeof read.subject === 'string' ? read.subject : '' } : null;
    }),
  /** The ticket a chat is linked to; null when none, or on an Adminium without the route. */
  link: async (id: string): Promise<TicketLink | null> =>
    orNone(async () => {
      const link = data<{ link?: TicketLink | null } | undefined>(await api.get(conversation(id, 'link')))?.link;
      return typeof link === 'object' && link !== null && typeof link.state === 'string' ? link : null;
    }),
  tickets: async (input: { app: string; q: string; conversation: string }): Promise<readonly TicketCandidate[]> => data<{ candidates?: TicketCandidate[] } | undefined>(await api.get(`${BASE}/tickets${query(input)}`))?.candidates ?? [],
  /** A page of the inbox; null on an Adminium without the route. */
  inbox: async (input: { filter: string; q: string; page: number; pageSize: number }): Promise<InboxPage | null> =>
    orNone(async () => {
      const read = data<InboxPage | undefined>(await api.get(`${BASE}/inbox${query(input)}`));
      return Array.isArray(read?.ids) && typeof read.counts === 'object' ? read : null;
    }),
  holidays: async (): Promise<Holidays | null> =>
    orNone(async () => {
      const read = data<Holidays | undefined>(await api.get(`${BASE}/holidays`));
      return Array.isArray(read?.sets) ? read : null;
    }),
  /** My switch and who is there; null on an Adminium without the route. */
  available: async (): Promise<Availability | null> => orNone(async () => availabilityOf(data<unknown>(await api.get(`${BASE}/available`)))),
  /** My switch on or off; answers who is there now. */
  setAvailable: async (available: boolean): Promise<Availability | null> => availabilityOf(data<unknown>(await api.post(`${BASE}/available`, { available }))),
  draft: async (id: string): Promise<{ draft: string; tokens: number }> => data<{ draft: string; tokens: number }>(await api.post(conversation(id, 'draft'), {})),
  pause: async (): Promise<{ pausedUntil: string | null }> => data<{ pausedUntil: string | null }>(await api.get(`${BASE}/pause`)),
  resume: async (): Promise<{ resumed: boolean }> => data<{ resumed: boolean }>(await api.post(`${BASE}/resume`, {})),
  ai: async (): Promise<AiState> => data<AiState>(await api.get(`${BASE}/ai`)),
  tryQuestion: async (question: string): Promise<Tried> => data<Tried>(await api.post(`${BASE}/ai/try`, { question })),
};

/** The people of this server, by id: who took a chat and who wrote a line. */
export async function readPeople(): Promise<ReadonlyMap<string, string>> {
  const reply = (await api.get('/api/v1/people?limit=200')) as { people?: unknown };
  const people = Array.isArray(reply.people) ? reply.people : [];
  return new Map(people.filter((one): one is { id: string; name: string } => typeof one === 'object' && one !== null && typeof (one as { id?: unknown }).id === 'string' && typeof (one as { name?: unknown }).name === 'string').map((one) => [one.id, one.name]));
}

/** The signed-in person's id. */
export async function readMe(): Promise<string | null> {
  const reply = (await api.get('/api/v1/me')) as { data?: { user?: { id?: unknown } } };
  const id = reply.data?.user?.id;
  return typeof id === 'string' ? id : null;
}

/** A refusal's status, code and details, whatever threw it. */
export function refusalOf(caught: unknown): { status: number | null; code: string; reason: string | null; details: Readonly<Record<string, unknown>> } {
  const error = (typeof caught === 'object' && caught !== null ? caught : {}) as { status?: unknown; code?: unknown; details?: unknown };
  const details = typeof error.details === 'object' && error.details !== null ? (error.details as Record<string, unknown>) : {};
  return {
    status: typeof error.status === 'number' ? error.status : null,
    code: typeof error.code === 'string' ? error.code : 'CLIENT_ERROR',
    reason: typeof details['reason'] === 'string' ? details['reason'] : null,
    details,
  };
}

/** The colleague a 409 `taken` names, or null. */
export function takenByOf(caught: unknown): ChatPerson | null {
  const said = refusalOf(caught);
  if (said.reason !== 'taken') return null;
  const by = said.details['by'];
  if (typeof by !== 'object' || by === null) return { id: '', name: '', firstName: '', initials: '' };
  const one = by as Record<string, unknown>;
  const text = (key: string): string => (typeof one[key] === 'string' ? (one[key] as string) : '');
  return { id: text('id'), name: text('name'), firstName: text('firstName'), initials: text('initials') };
}
