// @vitest-environment happy-dom
/** The driver's page as a driver uses it: from the yard to the last door, with and without a line. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetWorld, world } from '../testing/host.tsx';
import * as phone from './testing/phone.ts';

const { default: Page } = await import('./my-round/index.tsx');
const { forgetLists } = await import('./phone.ts');

/** Thursday, 13:40 in Berlin. */
const NOW = Date.parse('2027-03-11T12:40:00Z');
vi.mock('./picture.ts', () => ({ shrink: async (file: Blob) => file, blobOf: async () => new Blob(['ink'], { type: 'image/png' }) }));

let redraw: () => void = () => undefined;
const settle = (): Promise<void> => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 12))));
/** Goes where the page asked to go, as the dashboard's router does. */
const follow = async (): Promise<void> => {
  await settle();
  const last = world.navigated.at(-1);
  if (last !== undefined) {
    world.navigated.length = 0;
    world.splat = decodeURIComponent(last.to.replace('/add-ons/deliveries/', ''));
    redraw();
    await settle();
  }
};
const open = async (path = ''): Promise<void> => {
  world.splat = `deliveries-my-round${path}`;
  const { rerender } = render(<Page />);
  redraw = () => rerender(<Page />);
  await settle();
};
const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const press = async (name: string | RegExp): Promise<void> => {
  await act(async () => void fireEvent.click(button(name)));
  await follow();
};
const pick = async (name: string): Promise<void> => {
  await act(async () => void fireEvent.click(screen.getByRole('radio', { name })));
  await settle();
};
const type = async (label: string | RegExp, value: string): Promise<void> => {
  await act(async () => void fireEvent.change(screen.getByLabelText(label), { target: { value } }));
};
const link = (name: string | RegExp): HTMLElement => screen.getByRole('link', { name });
const text = (): string => {
  const copy = document.body.cloneNode(true) as HTMLElement;
  for (const style of copy.querySelectorAll('style')) style.remove();
  return copy.textContent!.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ');
};
const line = async (state: 'on' | 'off'): Promise<void> => {
  phone.adminium.line = state;
  if (state === 'on') {
    await act(async () => void window.dispatchEvent(new Event('online')));
    await settle();
    await settle();
  }
};
/** The office or another phone changed something. */
const changed = async (work: () => void): Promise<void> => {
  await act(async () => {
    work();
    phone.sync();
  });
  await settle();
};
const table = (name: string) => phone.adminium.rows(name);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  resetWorld();
  localStorage.clear();
  URL.createObjectURL = () => 'blob:photo';
  URL.revokeObjectURL = () => undefined;
});
afterEach(() => {
  cleanup();
  forgetLists();
  vi.useRealTimers();
});

describe('the round', () => {
  it('shows the next address, its note and the one thing to do, and the others under it', async () => {
    phone.newRound();
    await open();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('North · Green van');
    const next = screen.getByRole('article');
    for (const said of ['Next stop', 'Anna Berger', 'Ahornbogen 7, Uslar', 'Ring twice, the bell is weak', 'Tells Anna Berger that you are coming.']) expect(next.textContent).toContain(said);
    expect(text()).toContain('3 more after that');
    expect(link('Drive there').getAttribute('href')).toMatch(/^(geo|maps):/);
    // Nothing on the page goes to anybody's server by itself.
    expect(document.querySelectorAll('img, iframe, script').length).toBe(0);
    for (const one of document.querySelectorAll('a')) expect(one.getAttribute('href')).toMatch(/^(geo:|maps:|tel:|\/|https:\/\/github\.com\/Adminiumjs\/add-ons\/blob\/v)/);
  });

  it('says that there is none, and that this one is not theirs any more', async () => {
    phone.newRound();
    await open();
    await changed(() => phone.adminium.given.add(1));
    expect(text()).toContain('North is not your round any more.');
    expect(text()).not.toContain('Ahornbogen');
    await press('Seen');
    expect(text()).toContain('No round for you today');
  });

  it('says what the shop changed while the van is out', async () => {
    phone.newRound();
    await open();
    await changed(() => {
      phone.adminium.tables['stops']!.push({ ...table('stops')[1]!, id: 15, position: 5, name: 'Ina Eggers' });
      Object.assign(table('stops')[2]!, { line1: 'Neue Kelterei 9', changed_at: '2027-03-11T12:30:00Z' });
    });
    expect(text()).toContain('Your round has changed: 1 stop is new.');
    expect(text()).toMatch(/Café Morgenrot.*Changed/);
    await press(/Your round has changed/);
    expect(text()).toContain('Ina Eggers');
    await press(/Back|Stop 5/).catch(() => undefined);
    world.splat = 'deliveries-my-round/round/1/stop/13';
    redraw();
    await settle();
    expect(text()).toContain('Neue Kelterei 9');
  });
});

describe('at a door', () => {
  it('one press when the customer took it, and back to the round with the next address', async () => {
    phone.newRound();
    await open();
    await press(/Next stop/);
    await press('Hand over');
    await press('Anna Berger took it');
    expect(table('handovers')).toMatchObject([{ stop_id: 11, kind: 'door', by_customer: true }]);
    expect(text()).toContain('Anna Berger took it, ');
    expect(text()).toContain('Saved');
    expect(screen.getByRole('article').textContent).toContain('Oliver Brandt');
  });

  it('two presses in one moment are one hand-over', async () => {
    phone.newRound();
    await open('/round/1/stop/11/hand');
    await act(async () => {
      fireEvent.click(button('Anna Berger took it'));
      fireEvent.click(button('Anna Berger took it'));
    });
    await follow();
    expect(table('handovers')).toHaveLength(1);
  });

  it('without a line it is kept, says so, and goes when the line is back', async () => {
    phone.newRound();
    await open();
    await line('off');
    await press(/Next stop/);
    await press('Hand over');
    await press('A neighbour');
    await press('Save');
    expect(text()).toContain('Type the name.');
    await type('Name', 'Kolbe');
    await press('Save');
    expect(text()).toContain('A neighbour took it: Kolbe, ');
    expect(text()).toContain('Kept on this phone, not sent yet');
    expect(text()).toMatch(/No connection\. 1 thing waits on this phone\. List as of \d\d:\d\d\./);
    expect(table('handovers')).toEqual([]);
    await press(/No connection/);
    expect(text()).toContain('Nothing is lost.');
    await line('on');
    expect(table('handovers')).toMatchObject([{ kind: 'neighbour', to_name: 'Kolbe' }]);
    await waitFor(() => expect(text()).toContain('All sent'));
  });

  it('puts a wrong press right, and both stay', async () => {
    phone.newRound();
    await open('/round/1/stop/11/hand');
    await press('Anna Berger took it');
    await press('Wrong? Correct it');
    expect(text()).toContain('Who took it instead?');
    expect(document.querySelector('s')?.textContent).toBe('Anna Berger took it');
    await press('At the counter');
    expect(table('handovers')).toMatchObject([{ kind: 'door' }, { kind: 'counter', replaces_id: table('handovers')[0]!['id'] }]);
    // And one that did not happen at all.
    await press('Wrong? Correct it');
    await press(/pressed by mistake/);
    expect(table('late_acts')).toMatchObject([{ why: 'mistake', stop_ref: 11 }]);
    expect(button('Hand over')).toBeTruthy();
  });

  it('half of it: what the customer did not want comes back with the van', async () => {
    phone.newRound();
    await open('/round/1/stop/11/hand');
    await press('Something missing or damaged?');
    await press('Not wanted');
    expect(text()).toContain('1 of 2 not taken');
    await press('Now: who took it?');
    await press('Anna Berger took it');
    expect(table('stop_items')[0]).toMatchObject({ short: 1, damaged: 0, not_wanted: true });
    expect(phone.adminium.heard).toEqual(['stop_items:111', 'handovers:11']);
  });

  it('nothing taken at all is no hand-over: not wanted is not accepted, and what is only missing is asked about', async () => {
    phone.newRound();
    await open('/round/1/stop/11/hand');
    await press('Something missing or damaged?');
    await press('Not wanted');
    await press('One less');
    expect(text()).not.toContain('Now: who took it?');
    await press(/^Save: /);
    expect(table('handovers')).toEqual([]);
    expect(table('tries')).toMatchObject([{ stop_id: 11 }]);
    // The next try brings all of it.
    expect(table('stop_items')[0]).toMatchObject({ short: 0, damaged: 0 });
    cleanup();
    phone.newRound();
    await open('/round/1/stop/11/hand');
    await press('Something missing or damaged?');
    await press('One less');
    await press('One less');
    await press('Go on: why not?');
    expect(text()).toContain('Choose a reason first.');
  });

  it('money at the door that is not enough is written down for the office', async () => {
    phone.newRound();
    await open('/round/1/stop/13');
    expect(text()).toContain('Still to collect: €38.40');
    expect(text()).toContain('Drive there opens your map app.');
    await press('Hand over');
    await press('Not enough money, or a note');
    await press('Did not pay all of it');
    await type('A note for the office', 'Paid 20');
    await press('Now: who took it?');
    await press('Café Morgenrot took it');
    expect(table('handovers')[0]).toMatchObject({ short_paid: true, note: 'Paid 20' });
    // Somebody else took it than was pressed: the money is still not all there.
    await press('Wrong? Correct it');
    await press('At the counter');
    expect(table('handovers')[1]).toMatchObject({ kind: 'counter', short_paid: true, note: 'Paid 20' });
  });

  it('a shop that shows drivers no amounts shows none', async () => {
    phone.newRound('out', { amount_shown: false });
    await open('/round/1/stop/13');
    expect(text()).not.toContain('38.40');
  });

  it('asks for a signature where the shop does', async () => {
    phone.newRound('out', { proof_door: 'signature' });
    await open('/round/1/stop/11/hand');
    await press('Anna Berger took it');
    expect(text()).toContain('This shop asks for a signature.');
    await press('Save');
    expect(text()).toContain('Nobody has signed yet.');
    expect(table('handovers')).toEqual([]);
    await act(async () => void fireEvent.pointerDown(screen.getByRole('img', { name: 'Sign here' }), { clientX: 5, clientY: 5 }));
    await press('Save');
    await settle();
    expect(table('handovers')).toHaveLength(1);
    await waitFor(() => expect(table('proofs')).toMatchObject([{ kind: 'signature', handover_id: table('handovers')[0]!['id'] }]));
  });

  it('somebody who cannot sign holds nobody up', async () => {
    phone.newRound('out', { proof_door: 'signature' });
    await open('/round/1/stop/11/hand');
    await press('Anna Berger took it');
    await press('They cannot sign');
    expect(table('handovers')[0]).toMatchObject({ no_proof: 'cannot_sign' });
  });

  it('left somewhere, with a photo', async () => {
    phone.newRound();
    await open('/round/1/stop/11/hand');
    await press('Left somewhere');
    expect(text()).toContain('Note from the shop');
    await press('Garage door');
    expect(text()).toContain('The parcel only.');
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
    expect([input.accept, input.getAttribute('capture')]).toEqual(['image/*', 'environment']);
    await act(async () => void fireEvent.change(input, { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } }));
    await settle();
    await press('Save');
    expect(table('handovers')).toMatchObject([{ kind: 'left', left_at: 'garage' }]);
    await waitFor(() => expect(table('proofs')).toHaveLength(1));
  });

  it('left somewhere, with half of it missing and a note: both go along', async () => {
    phone.newRound('out', { proof_left: 'note' });
    await open('/round/1/stop/11/hand');
    await press('Something missing or damaged?');
    await press('One less');
    await press('Now: who took it?');
    await press('A note for the office');
    await type('A note for the office', 'The gate was open');
    await press('Now: who took it?');
    await press('Left somewhere');
    await press('Shed');
    await type('Where exactly?', 'On the shelf');
    await press('Save');
    expect(table('stop_items')[0]).toMatchObject({ short: 1, damaged: 0 });
    expect(table('handovers')).toMatchObject([{ kind: 'left', left_at: 'shed', left_where: 'On the shelf', note: 'The gate was open' }]);
  });

  it('a photo taken before the page was closed is still there', async () => {
    phone.newRound();
    await open('/round/1/stop/11/left');
    await press('Shed');
    await act(async () => void fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } }));
    await settle();
    const path = world.splat;
    cleanup();
    await open(path.replace('deliveries-my-round', ''));
    await settle();
    expect(text()).toContain('Your photo is here. Go on?');
    await press('Go on');
    expect(table('handovers')).toMatchObject([{ left_at: 'shed' }]);
  });

  it('without a photo the office reads why, and a shop may ask for a note instead', async () => {
    phone.newRound();
    await open('/round/1/stop/11/left');
    await press('Terrace');
    await press('Go on without a photo');
    await pick('It is too dark');
    await press('Save');
    expect(table('handovers')[0]).toMatchObject({ left_at: 'terrace', no_proof: 'dark' });
    cleanup();
    forgetLists();
    phone.newRound('out', { proof_left: 'note' });
    await open('/round/1/stop/12/left');
    await press('Terrace');
    await type('Where exactly?', 'Behind the rain barrel');
    await press('Save');
    expect(table('handovers')[0]).toMatchObject({ left_at: 'terrace', left_where: 'Behind the rain barrel' });
  });

  it('could not deliver: a reason first, and a photo where the reason asks for one', async () => {
    phone.newRound();
    await open('/round/1/stop/11');
    await press('Could not deliver');
    expect(button('Save').getAttribute('aria-disabled')).toBe('true');
    await pick('Nobody there');
    expect(text()).toContain('It will be put on another day.');
    await press('Save');
    expect(table('tries')).toMatchObject([{ stop_id: 11, reason_id: 7 }]);
    expect(text()).toContain('Could not deliver: Nobody there, ');
    world.splat = 'deliveries-my-round/round/1/stop/12/fail';
    redraw();
    await settle();
    await pick('Damaged');
    await press('Go on: a photo');
    expect(text()).toContain('A photo of the damage');
  });

  it('called back while the stop is open: a red band over everything, and what was done all the same', async () => {
    phone.newRound();
    await open('/round/1/stop/11/hand');
    await changed(() => Object.assign(table('stops')[0]!, { recalled: true, changed_at: '2027-03-11T12:41:00Z' }));
    const band = screen.getByRole('dialog', { name: 'Do not deliver' });
    expect(band.textContent).toMatch(/The shop called this back at \d\d:41\. Bring it along\./);
    await press('Seen');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(text()).toContain('In the van for this stop');
    expect(screen.queryByRole('link', { name: 'Drive there' })).toBeNull();
    await press('It was already handed over');
    await press('Anna Berger took it');
    world.splat = 'deliveries-my-round/round/1/stop/11';
    redraw();
    await settle();
    expect(text()).toContain('the office sees both');
  });

  it('a stop whose person was removed: its number, its things, and the office to ask', async () => {
    phone.newRound();
    await open('/round/1/stop/11');
    await changed(() => Object.assign(table('stops')[0]!, { name: null, phone: null, email: null, line1: null, line2: null, postcode: null, town: null, place: null, note: null, address_key: null, changed_at: '2027-03-11T12:41:00Z' }));
    expect(text()).toContain('No name and no address');
    expect(text()).toContain('Ask the office what to do with this stop.');
    expect(text()).not.toContain('Anna Berger');
    expect(screen.queryByRole('link', { name: 'Drive there' })).toBeNull();
    expect(button('Could not deliver')).toBeTruthy();
    cleanup();
    await open('/round/1');
    expect(text()).toContain('No name and no address');
  });

  it('a wrong pin sends the address as text from then on', async () => {
    phone.newRound();
    await open('/round/1/stop/11');
    await press('This pin is wrong');
    expect(table('stops')[0]).toMatchObject({ pin_wrong: true });
    expect(decodeURIComponent(link('Drive there').getAttribute('href')!)).toContain('Ahornbogen 7, 37170 Uslar');
  });
});

describe('what was not taken', () => {
  it('says who was first, and that the office knows', async () => {
    phone.newRound();
    await open('/round/1/stop/11/hand');
    phone.adminium.line = 'off';
    await press('Anna Berger took it');
    phone.adminium.put('handovers', { stop_id: 11, run_id: 1, kind: 'door', by_customer: true, by_name: 'Selin', said_at: '2027-03-11T12:30:00Z' });
    await line('on');
    expect(text()).toMatch(/Already entered by Selin, \d\d:30/);
    world.splat = 'deliveries-my-round/waiting';
    redraw();
    await settle();
    expect(text()).toContain('1 was not taken');
    expect(text()).toContain('The office knows.');
    await press('Seen');
    expect(text()).toContain('All sent');
  });
});

describe('before and after', () => {
  it('from the yard: the van, the start', async () => {
    phone.newRound('ready');
    await open();
    expect(text()).toMatch(/Start (Thu, Mar 11, )?\d\d:00 at the depot/);
    await press('Load the van');
    expect(text()).toContain('0 of 4 are in');
    await press('Check the van');
    await press('All fine');
    expect(text()).toContain('4 stops');
    await waitFor(() => expect(text()).toMatch(/Van checked, \d\d:\d\d\. All fine\./));
    expect(text()).toContain('Customers with a mail address (3) get the message that you have left.');
    await press('Start round');
    expect(table('runs')[0]).toMatchObject({ state: 'out' });
    expect(text()).toContain('Round started, ');
    expect(screen.getByRole('article').textContent).toContain('Next stop');
  });

  it('a van that must not drive stays in the yard until the office has answered', async () => {
    phone.newRound('ready');
    await open('/round/1/van');
    await press('Report a fault');
    await press('Report it');
    expect(text()).toContain('Say whether the van may drive.');
    await type('What is wrong?', 'The brake drags');
    await pick('It must not drive');
    await press('Report it');
    expect(table('vehicle_faults')).toMatchObject([{ vehicle_id: 5, text: 'The brake drags', stops_use: true }]);
    await changed(() => Object.assign(table('vehicles')[0]!, { has_bar: true }));
    expect(text()).toContain('Green van must not drive.');
    expect(button('Start round').getAttribute('aria-disabled')).toBe('true');
    await changed(() => {
      // The van's own mark follows a moment later: the page goes by the fault itself.
      Object.assign(table('vehicle_faults')[0]!, { state: 'fixed', fixed_name: 'Selin', fixed_note: 'Looked at it, all right' });
    });
    expect(text()).toContain('Selin: the van may drive again. Looked at it, all right');
  });

  it('ends only when every stop is answered for; then the addresses are gone', async () => {
    phone.newRound();
    await open('/round/1/finish');
    expect(text()).toContain('4 stops are still open.');
    expect(button('Finish round').getAttribute('aria-disabled')).toBe('true');
    for (const id of [11, 12, 13]) {
      world.splat = `deliveries-my-round/round/1/stop/${String(id)}/hand`;
      redraw();
      await settle();
      await press(/took it$/);
    }
    world.splat = 'deliveries-my-round/round/1/stop/14/fail';
    redraw();
    await settle();
    await pick('Nobody there');
    await press('Save');
    expect(text()).toContain('All stops are done');
    await press('Finish round');
    expect(text()).toMatch(/3 delivered ?1 not delivered/);
    expect(text()).toMatch(/These come back with you2 × Box/);
    await line('off');
    await press('Finish round');
    expect(text()).toContain('1 thing is still being sent. Keep the phone on.');
    await changed(() => Object.assign(table('runs')[0]!, { stops_done: 3, stops_failed: 1 }));
    await line('on');
    await waitFor(() => expect(text()).toContain('Everything is sent. You can put the phone away.'));
    expect(text()).toContain('3 delivered');
    expect(text()).not.toContain('being checked');
    // One is taken back afterwards: the sums say so instead of losing it.
    await changed(() => Object.assign(table('runs')[0]!, { stops_all: 4, stops_open: 0, stops_done: 2, stops_failed: 1 }));
    await waitFor(() => expect(text()).toMatch(/2 delivered ?1 not delivered ?1 being checked by the office/));
    for (const gone of ['Ahornbogen', 'Anna Berger', 'Uslar', 'Brandt']) expect(text()).not.toContain(gone);
  });

  it('two rounds on one day: both are there, and the second waits for the first', async () => {
    phone.newRound();
    phone.adminium.tables['runs']!.push({ ...table('runs')[0]!, id: 2, name: 'Evening', state: 'ready', starts_at: '2027-03-11T16:00:00Z', left_said_at: null });
    phone.sync();
    await open();
    expect(text()).toContain('My rounds');
    expect(text()).toContain('Next: Anna Berger');
    world.splat = 'deliveries-my-round/round/2/start';
    redraw();
    await settle();
    expect(text()).toContain('Finish North first. 4 stops are still open there.');
    await press('Go to North');
    expect(screen.getByRole('article').textContent).toContain('Anna Berger');
  });
});
