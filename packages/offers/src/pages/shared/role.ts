/**
 * WHAT THE SIGNED-IN READER MAY DO, asked of Adminium once and read by every
 * screen. A control the reader may not use is not drawn; the server refuses
 * anyway.
 */
import { useAccess } from './host.ts';

export interface Role {
  ready: boolean;
  /** Top up, adjust, issue a card by hand, give credit. */
  cardMoney: boolean;
  cancelCard: boolean;
  /** Send a card's or a voucher's mail again. */
  sendCard: boolean;
  sendVoucher: boolean;
  issueVoucher: boolean;
  makeBatch: boolean;
  /** Make a batch of printed gift cards. */
  makeCardBatch: boolean;
  /** Activate a printed card when it is sold, by its code. */
  activateCard: boolean;
  /** Record a voucher's use by hand. */
  useVoucher: boolean;
  /** A whole code, where the table holds one. */
  readsCode: boolean;
  readsBalance: boolean;
  editOffers: boolean;
  readsGroups: boolean;
  readsBatches: boolean;
  /** Change how points are earned, the rewards and the levels. */
  editPoints: boolean;
  /** Take a guest in, undo a reward, let a member leave. */
  serveMembers: boolean;
  /** Give or take points by hand, and join two members. */
  adjustPoints: boolean;
  /** A member's address and mobile. */
  readsMemberAddress: boolean;
  /** Change how Adminium works out a table's columns. */
  changeRules: boolean;
}

export function useRole(): Role {
  const access = useAccess();
  return {
    ready: access.ready,
    cardMoney: access.canCreate('card_actions'),
    cancelCard: access.canMove('gift_cards', 'cancel-card'),
    sendCard: access.canMove('gift_cards', 'send-again'),
    sendVoucher: access.canMove('vouchers', 'send-again'),
    issueVoucher: access.canCreate('vouchers'),
    makeBatch: access.canCreate('voucher_batches'),
    makeCardBatch: access.canCreate('card_batches'),
    activateCard: access.canCreate('card_activations'),
    useVoucher: access.canCreate('voucher_actions'),
    readsCode: access.canRead('gift_cards', ['code']),
    readsBalance: access.canRead('gift_cards', ['balance']),
    editOffers: access.canCreate('offers'),
    readsGroups: access.canRead('groups'),
    readsBatches: access.canRead('voucher_batches'),
    editPoints: access.canCreate('points_rewards'),
    serveMembers: access.canCreate('points_actions'),
    adjustPoints: access.canCreate('points_adjustments'),
    readsMemberAddress: access.canRead('points_members', ['email', 'mobile']),
    changeRules: access.has('system:schema:remap'),
  };
}
