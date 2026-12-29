/**
 * E-invoices in the settings: what they are and for whom, the business's
 * details in parts, and the switch.
 *
 * ── THE SWITCH IS A DAY, TODAY OR LATER ────────────────────────────────────
 *
 * Whether an invoice is an e-invoice is decided once, when it is issued: one
 * that went out this morning stays the PDF it was. A day in the past would
 * promise otherwise, so none can be chosen. Which day is today, the host says (`payload.today`, in the business's own time
 * zone); a host that does not say it does not keep originals either, and the
 * switch says what it needs instead of pretending.
 *
 * It cannot be turned on while a detail of the business itself is missing:
 * every invoice of the first day would be held back for the same reason.
 */
import { useState } from 'react';

import type { SettingsPanelPayload } from '@adminium/add-on-host';

import { isCountry, isIban, isVatId, compactVatId } from '../einvoice/codes.ts';
import { ownGaps } from '../einvoice/own-details.ts';
import type { StringKey } from '../i18n/strings.ts';
import { useLocale, useT } from '../i18n/t.ts';
import { settingsFrom } from '../settings.ts';
import { Committed } from './Committed.tsx';
import { Button, Field, inputStyle, Note } from './atoms.tsx';

export function EInvoices({ payload }: { payload: SettingsPanelPayload }) {
  const t = useT();
  const locale = useLocale();
  const settings = settingsFrom(payload.settings);
  const { seller } = settings;
  const [problem, setProblem] = useState<{ key: string; text: StringKey } | null>(null);

  const on = settings.einvoicesFrom !== '';
  const today = (payload.capabilities ?? []).includes('document-originals') ? payload.today : undefined;
  const { missing, address } = ownGaps(settings);
  const [chosen, setChosen] = useState<string | null>(null);
  const first = chosen ?? today ?? '';
  // Days in this form compare as text. An emptied field is no day either.
  const past = today !== undefined && !(first >= today);
  const abroad = seller.country !== '' && seller.country !== 'DE';
  const complete = missing.length === 0 && !address && !abroad;

  /** Saves what was typed, or says why not and keeps the saved one. */
  const commit = (key: string, holds: (typed: string) => boolean = () => true, wrong?: StringKey) => (typed: string) => {
    if (typed !== '' && !holds(typed)) {
      setProblem({ key, text: wrong! });
      return false;
    }
    if (problem?.key === key) setProblem(null);
    payload.patch({ [key]: typed });
    return true;
  };
  const help = (key: string, words: StringKey): string => t(problem?.key === key ? problem.text : words);

  const row = { display: 'flex', gap: 10, flexWrap: 'wrap', marginBlockStart: 8 } as const;
  const names = new Intl.ListFormat(locale, { type: 'conjunction' });

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 11, padding: '12px 14px' }}>
      <Note>{t('addon.invoices.einvoice.about')}</Note>
      <Note style={{ marginBlockStart: 6 }}>{t('addon.invoices.einvoice.original')}</Note>
      <Note style={{ marginBlockStart: 6 }}>{t('addon.invoices.einvoice.apps')}</Note>

      <details open={on || seller.street !== '' || seller.country !== '' || undefined} style={{ marginBlockStart: 10 }}>
        <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: 'var(--fg)' }}>{t('addon.invoices.einvoice.details')}</summary>

        <div style={row}>
          <Field label={t('addon.invoices.setting.seller_street')}>
            <Committed value={seller.street} onCommit={commit('seller_street')} />
          </Field>
          <Field label={t('addon.invoices.setting.seller_postcode')}>
            <Committed value={seller.postcode} onCommit={commit('seller_postcode')} />
          </Field>
          <Field label={t('addon.invoices.setting.seller_city')}>
            <Committed value={seller.city} onCommit={commit('seller_city')} />
          </Field>
          <Field label={t('addon.invoices.setting.seller_country')}>
            <Committed value={seller.country} onCommit={(typed) => commit('seller_country', isCountry, 'addon.invoices.problem.country')(typed.toUpperCase())} />
          </Field>
        </div>
        <Note>{`${t('addon.invoices.setting.seller.help')} ${help('seller_country', 'addon.invoices.setting.seller_country.help')}`}</Note>

        <div style={row}>
          <Field label={t('addon.invoices.setting.vat_id')}>
            <Committed value={seller.vatId} onCommit={commit('vat_id', (typed) => isVatId(compactVatId(typed)), 'addon.invoices.problem.vatId')} />
          </Field>
        </div>
        <Note>{help('vat_id', 'addon.invoices.setting.vat_id.help')}</Note>

        <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBlockStart: 8 }}>
          <input
            type="checkbox"
            checked={settings.smallBusiness}
            onChange={(event) => {
              payload.patch({ small_business: event.target.checked });
            }}
          />
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--fg-muted)' }}>{t('addon.invoices.setting.small_business')}</span>
        </label>
        <Note>{t('addon.invoices.setting.small_business.help')}</Note>

        <div style={row}>
          <Field label={t('addon.invoices.setting.iban')}>
            <Committed value={seller.iban} onCommit={commit('iban', (typed) => isIban(typed.replace(/\s+/g, '').toUpperCase()), 'addon.invoices.problem.iban')} />
          </Field>
          <Field label={t('addon.invoices.setting.bic')}>
            <Committed value={seller.bic} onCommit={commit('bic')} />
          </Field>
          <Field label={t('addon.invoices.setting.account_holder')}>
            <Committed value={seller.accountHolder} onCommit={commit('account_holder')} />
          </Field>
        </div>
        <Note>{help('iban', 'addon.invoices.setting.iban.help')}</Note>

        <div style={row}>
          <Field label={t('addon.invoices.setting.contact_name')}>
            <Committed value={seller.contactName} onCommit={commit('contact_name')} />
          </Field>
          <Field label={t('addon.invoices.setting.contact_phone')}>
            <Committed value={seller.contactPhone} onCommit={commit('contact_phone')} />
          </Field>
          <Field label={t('addon.invoices.setting.contact_email')}>
            <Committed value={seller.contactEmail} onCommit={commit('contact_email')} />
          </Field>
        </div>
        <Note>{t('addon.invoices.setting.contact.help')}</Note>
      </details>

      <div style={{ marginBlockStart: 10, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
        {on ? (
          <strong style={{ fontSize: 12.5, color: 'var(--fg)' }}>
            {t('addon.invoices.einvoice.on', {
              date: new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${settings.einvoicesFrom}T00:00:00.000Z`)),
            })}
          </strong>
        ) : null}
        {missing.length > 0 ? (
          <Note>{t('addon.invoices.einvoice.missing', { fields: names.format(missing.map((key) => t(`addon.invoices.setting.${key}`))) })}</Note>
        ) : null}
        {address ? <Note>{t('addon.invoices.einvoice.address')}</Note> : null}
        {abroad ? <Note>{t('addon.invoices.einvoice.germany')}</Note> : null}
        {on ? (
          <Button
            variant="ghost"
            onClick={() => {
              payload.patch({ einvoices_from: '' });
            }}
          >
            {t('addon.invoices.einvoice.turnOff')}
          </Button>
        ) : (
          <>
            {today === undefined ? <Note>{t('addon.invoices.einvoice.newer')}</Note> : null}
            {today !== undefined ? (
              // In a row of its own: a field grows along what holds it, which here runs down the page.
              <div style={{ display: 'flex' }}>
                <Field label={t('addon.invoices.setting.einvoices_from')}>
                  <input
                    type="date"
                    style={inputStyle}
                    min={today}
                    value={first}
                    onChange={(event) => {
                      setChosen(event.target.value);
                    }}
                  />
                </Field>
              </div>
            ) : null}
            <Note>{t(past ? 'addon.invoices.problem.day' : 'addon.invoices.einvoice.stays')}</Note>
            <Button
              disabled={today === undefined || past || !complete}
              onClick={() => {
                if (today !== undefined && !past) payload.patch({ einvoices_from: first });
              }}
            >
              {t('addon.invoices.einvoice.turnOn')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
