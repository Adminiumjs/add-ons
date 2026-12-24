import { it } from 'vitest';
import { T, open } from './world.ts';
it('x', async () => {
  const b = await open('sqlite', 9);
  try {
    const order = await b.world.make('counter_orders', { number: '1042', ship_name: 'Anna Berger', address_line1: 'Lindenweg 4', zip: '84453' });
    const l = await b.world.make('counter_order_lines', { order_id: order['id'], label: 'Milk', qty: 2 });
    const r = await b.world.change('counter_orders', order['id'], { status: 'packed' });
    console.log(JSON.stringify([l, r.body, await b.world.rows(T('stop_items')), await b.world.rows(T('stops')), await b.world.rows(T('stop_receipts')), await b.world.why()], null, 1).slice(0, 6000));
  } finally { await b.world.close(); }
});
