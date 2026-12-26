/**
 * A round: one van, one driver, one stretch of time.
 *
 * WHOSE IT IS decides everything a driver may read: the stops, their lines,
 * the hand-overs and the pictures all hang on the round, and the round names
 * its driver. When a round closes, Adminium empties `driver_id` in the same
 * move, so all of it is out of the driver's reach at once; `drove_id` keeps
 * for the office who it was.
 */
import { HAS_GONE } from '../shared/stages.ts';
import { all, bool, choice, createdAt, day, empty, en, fk, int, isLate, moment, pk, stamped, becomes, text, worked, type Doc } from './build.ts';

/** Hours after which a finished round leaves the driver's phone, and after which a forgotten one is closed. */
export const CLOSED_AFTER_HOURS = 12;
export const FORGOTTEN_AFTER_HOURS = 36;
/** A round goes some days after the last of its stops. */
export const ROUND_KEPT_DAYS = 410;

const forgotten = { column: 'ends_at', plus: { hours: FORGOTTEN_AFTER_HOURS } };
/** What a round needs before it is let out: somebody to drive it, a van that may, and something to deliver. */
const mayLeave = {
  where: [{ column: 'driver_id', isNull: false }, { column: 'vehicle_id', isNull: false }, { column: 'stops_all', gte: 1 }],
  linked: [{ via: 'vehicle_id', where: [{ column: 'active', eq: true }, { column: 'has_bar', eq: 0 }] }],
};

/** Whatever hangs on a round is read through its driver's name, whatever state the round is in: it closes only as the name is taken out, by hand or by itself. */
const closing: Doc = { to: 'closed', roles: ['planner'], requires: { where: [{ column: 'driver_id', isNull: true }] } };

export const runs: Doc = {
  ref: 'runs',
  label: en('Round'),
  labelPlural: en('Rounds'),
  keyField: 'name',
  indexes: [['day', 'state'], ['driver_id', 'state']],
  belongs: [{ column: 'driver_id', set: 'anyone' }],
  occupies: { resource: ['vehicle_id', 'driver_id'], start: 'starts_at', end: 'ends_at', countWhere: { column: 'state', values: ['planning', 'ready', 'out'] } },
  expire: { after: 'ends_at', days: ROUND_KEPT_DAYS },
  // Let out, left, over: written onto each of its stops, so that each customer and each order hears it.
  postings: [
    { id: 'let-out', into: { addOn: 'deliveries', ledger: 'rounds', action: 'round' }, post: { on: { to: ['ready'] } }, reverse: { on: { to: ['planning'], from: ['ready'] } }, map: { what: { value: 'released' } } },
    { id: 'left', into: { addOn: 'deliveries', ledger: 'rounds', action: 'round' }, post: { on: { to: ['out'] } }, map: { what: { value: 'left' } } },
    { id: 'over', into: { addOn: 'deliveries', ledger: 'rounds', action: 'round' }, post: { on: { to: ['done', 'closed'] } }, map: { what: { value: 'over' } } },
  ],
  states: {
    column: 'state',
    initial: 'planning',
    moves: {
      planning: [{ to: 'ready', roles: ['planner'], requires: mayLeave }, { to: 'dropped', roles: ['planner'], requires: { where: [{ column: 'stops_all', eq: 0 }] } }],
      ready: [{ to: 'planning', roles: ['planner'] }, { to: 'out', requires: mayLeave }, closing],
      // Everything answered for, or the planner with a reason.
      out: [{ to: 'done', requires: { where: [{ column: 'may_end', eq: 1 }] } }, closing],
      done: [closing],
    },
    timed: [
      { from: 'done', to: 'closed', at: { column: 'back_at', plus: { hours: CLOSED_AFTER_HOURS } }, set: { driver_id: null } },
      { from: 'ready', to: 'closed', at: forgotten, set: { driver_id: null } },
      { from: 'out', to: 'closed', at: forgotten, set: { driver_id: null } },
    ],
  },
  columns: [
    pk,
    day('day', 'Day'),
    text('name', 'Name', 80, empty),
    // What it is called while nobody gave it a name: "Round 2", said in the language of whoever reads it.
    int('number', 'Number on its day', empty),
    fk('vehicle_id', 'Van', 'vehicles', empty),
    text('driver_id', 'Who drives', 36, { nullable: true, rules: { staff: true } }),
    text('drove_id', 'Who drove', 36, { nullable: true, rules: { staff: true, stamp: { set: { copy: 'driver_id' }, on: { column: 'state', values: ['ready', 'out', 'done'] } } } }),
    fk('depot_id', 'Depot', 'depots', empty),
    moment('starts_at', 'Starts'),
    moment('ends_at', 'Back by'),
    choice('state', 'State', { planning: 'Being put together', ready: 'Ready', out: 'On the road', done: 'Finished', closed: 'Closed', dropped: 'Dropped' }, { default: 'planning' }),
    text('note', 'Note for the driver', 500, empty),
    moment('released_at', 'Released', stamped('now', becomes('state', 'ready'))),
    moment('left_at', 'Set off', stamped('now', becomes('state', 'out'))),
    moment('back_at', 'Came back', stamped('now', becomes('state', 'done'))),
    // What the phone said, which may be long before the server heard it.
    moment('left_said_at', 'Set off, as the phone says', empty),
    worked('left_fresh', 'Heard within the hour', isLate('left_said_at', 'left_at', 60, 0, 1)),
    moment('back_said_at', 'Came back, as the phone says', empty),
    int('stops_all', 'Stops', { nullable: true, rules: { rollup: { from: 'stops', via: 'run_id', sum: 'on_round' } } }),
    int('stops_open', 'Still open', { nullable: true, rules: { rollup: { from: 'stops', via: 'run_id', sum: 'is_open' } } }),
    int('stops_done', 'Delivered', { nullable: true, rules: { rollup: { from: 'stops', via: 'run_id', count: true, where: { column: 'state', eq: 'delivered' } } } }),
    int('stops_failed', 'Not delivered', { nullable: true, rules: { rollup: { from: 'stops', via: 'run_id', count: true, where: { column: 'state', eq: 'failed' } } } }),
    // Missed or left open here, and off this round since: they were on it all the same.
    int('stops_left', 'Not delivered, and off it since', { nullable: true, rules: { rollup: { from: 'stops', via: 'left_run_id', sum: 'left_missed' } } }),
    int('stops_late', 'Delivered, as was said once it was over', { nullable: true, rules: { rollup: { from: 'stops', via: 'left_run_id', sum: 'left_done' } } }),
    // A round of last week has one copy on a day, and one that broke off half way is gone on with.
    text('copy_key', 'Copy of', 64, { nullable: true, unique: true }),
    bool('copying', 'Not copied to the end', false),
    text('end_reason', 'Ended before every stop was answered for, because', 300, empty),
    worked('may_end', 'May be ended', { if: [{ gt: [{ coalesce: ['stops_open', 0] }, 0] }, { if: [{ isNull: 'end_reason' }, 0, 1] }, 1] }),
    /**
     * What its driver was told last, written as the mail to them has gone: a round planned back and forth writes to
     * nobody twice, and one that goes back to somebody who had it before is news again. The day of the round while a mail is due, `HAS_GONE` once it went.
     */
    day('driver_mail', 'Mail to the driver', stamped({ addDays: { date: 'starts_at', days: 0 } }, { columns: ['state', 'driver_id', 'vehicle_id', 'starts_at'] })),
    text('told_driver', 'Driver who was told', 36, { nullable: true, rules: { staff: true, stamp: { set: { copy: 'driver_id' }, on: becomes('driver_mail', HAS_GONE) } } }),
    fk('told_vehicle', 'Van the driver was told', 'vehicles', stamped({ copy: 'vehicle_id' }, becomes('driver_mail', HAS_GONE))),
    moment('told_start', 'Start the driver was told', stamped({ copy: 'starts_at' }, becomes('driver_mail', HAS_GONE))),
    // 0 for nothing, 1 for a round that is new to its driver, 2 for one with another van or another start.
    worked('driver_news', 'Not told to the driver yet', {
      if: [{ same: ['told_driver', 'driver_id'] }, { if: [all({ same: ['told_vehicle', 'vehicle_id'] }, { lte: [{ hoursBetween: ['told_start', 'starts_at'] }, 0] }), 0, 2] }, 1],
    }),
    { ref: 'route', type: 'json', nullable: true, label: en('Way, as last worked out') },
    createdAt,
  ],
};
