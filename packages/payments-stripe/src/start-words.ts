/**
 * WHAT THE STRIPE PAGE SAYS OF A MEMBERSHIP THAT STARTS LATER. Pure.
 *
 * Stripe can hold a first charge back only as what it calls a trial, and says
 * so in words of its own that cannot be changed. The one line that is ours
 * (`custom_text.submit`, shown at the button) says what it really is: when the
 * membership starts, that nothing is taken today, and what is taken that day.
 */

type Say = (at: { date: string; amount: string; total: string; fee: string | null }) => string;

const WORDS: Readonly<Record<string, Say>> = {
  'en-US': ({ date, amount, total, fee }) =>
    `Your membership starts on ${date}. Nothing is charged today; ` + (fee === null ? `the first payment of ${amount} is taken on that day.` : `on that day ${total} is taken: ${amount} for the first period and a joining fee of ${fee}, once.`),
  'de-DE': ({ date, amount, total, fee }) =>
    `Ihre Mitgliedschaft beginnt am ${date}. Heute wird nichts abgebucht; ` + (fee === null ? `die erste Zahlung von ${amount} erfolgt an diesem Tag.` : `an diesem Tag werden ${total} abgebucht: ${amount} für den ersten Zeitraum und einmalig ${fee} Aufnahmegebühr.`),
  'fr-FR': ({ date, amount, total, fee }) =>
    `Votre adhésion commence le ${date}. Rien n’est débité aujourd’hui ; ` + (fee === null ? `le premier paiement de ${amount} est prélevé ce jour-là.` : `ce jour-là, ${total} sont prélevés : ${amount} pour la première période et ${fee} de frais d’inscription, une seule fois.`),
  'da-DK': ({ date, amount, total, fee }) =>
    `Dit medlemskab starter den ${date}. Der trækkes intet i dag; ` + (fee === null ? `den første betaling på ${amount} trækkes den dag.` : `den dag trækkes ${total}: ${amount} for den første periode og et indmeldelsesgebyr på ${fee}, kun én gang.`),
  'cs-CZ': ({ date, amount, total, fee }) =>
    `Vaše členství začíná ${date}. Dnes se nic nestrhává; ` + (fee === null ? `první platba ${amount} se strhne v tento den.` : `v tento den se strhne ${total}: ${amount} za první období a jednorázový vstupní poplatek ${fee}.`),
  'ar-EG': ({ date, amount, total, fee }) =>
    `تبدأ عضويتك في ${date}. لن يُخصم أي مبلغ اليوم؛ ` + (fee === null ? `وتُخصم الدفعة الأولى وقدرها ${amount} في ذلك اليوم.` : `وفي ذلك اليوم يُخصم ${total}: ${amount} عن الفترة الأولى و${fee} رسوم انضمام لمرة واحدة.`),
  'zh-CN': ({ date, amount, total, fee }) => `您的会员资格从 ${date} 开始。今天不扣款；` + (fee === null ? `首期款项 ${amount} 将在该日扣除。` : `该日将扣除 ${total}：首期 ${amount}，以及一次性入会费 ${fee}。`),
  'zh-TW': ({ date, amount, total, fee }) => `您的會員資格從 ${date} 開始。今天不扣款；` + (fee === null ? `首期款項 ${amount} 將於該日扣除。` : `該日將扣除 ${total}：首期 ${amount}，以及一次性入會費 ${fee}。`),
};

export const START_LOCALES = Object.keys(WORDS);

/**
 * `at`: the first charge, whose day in UTC is the day the membership starts
 * (the engine sets it so for every time zone). Amounts are decimals in major units.
 */
export function startWords(input: { locale: string | null; at: number; amount: string; total: string; fee: string | null; currency: string }): string {
  const locale = input.locale !== null && WORDS[input.locale] !== undefined ? input.locale : 'en-US';
  const money = (value: string) => new Intl.NumberFormat(locale, { style: 'currency', currency: input.currency }).format(value as unknown as number);
  return WORDS[locale]!({
    date: new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(input.at),
    amount: money(input.amount),
    total: money(input.total),
    fee: input.fee === null ? null : money(input.fee),
  });
}
