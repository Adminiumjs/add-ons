/** Whether somebody wants mails about open shifts, said twice: Adminium asks the one when a mail is made and the others when it goes. `id`: their own row. */
export const wanted = (to: boolean, id: number): { mails: boolean; no_offers: number | null; self_id: number | null } => ({ mails: to, no_offers: to ? null : 1, self_id: to ? null : id });
