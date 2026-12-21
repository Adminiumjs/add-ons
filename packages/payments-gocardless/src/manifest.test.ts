/** The manifest, held to what it promises, with the validator an install uses. */
import { validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import { OUTPUT } from '../vite.config.ts';
import { NEVER_IN_A_BROWSER } from './add-on-facts.ts';
import { GOCARDLESS_HOSTS } from './wire.ts';

const HOSTS = (['test', 'live'] as const).flatMap((mode) => [new URL(GOCARDLESS_HOSTS[mode].api).hostname, GOCARDLESS_HOSTS[mode].pay]);

describe('the Bank debit payments manifest', () => {
  it('validates with the validator an install uses', () => {
    const result = validateManifest(manifest);
    expect(result.ok ? [] : result.issues.map((issue) => `${issue.path} ${issue.message}`)).toEqual([]);
  });

  it('provides both contracts from the file the build writes, and has no screen', () => {
    expect(manifest.addOn.provides).toEqual([
      { contract: 'payment-provider', version: 1, server: OUTPUT.server },
      { contract: 'subscription-provider', version: 1, server: OUTPUT.server },
    ]);
    expect(manifest.addOn).not.toHaveProperty('slots');
    expect(manifest.addOn).not.toHaveProperty('pages');
  });

  it('may reach the API and the payer’s page of each mode and nothing else: no sign-in for other accounts', () => {
    expect([...manifest.addOn.network.allow].sort()).toEqual([...HOSTS].sort());
    expect(manifest.addOn.connect).toEqual({ kind: 'api-key' });
  });

  it('keeps both settings secret, shows nothing to the public, and says what must not reach a browser', () => {
    expect(manifest.addOn.publicSettings).toEqual([]);
    expect(manifest.settings.map((setting) => [setting.key, setting.secret])).toEqual([['access_token', true], ['webhook_secret', true]]);
    const declared = NEVER_IN_A_BROWSER.map((one) => one.text);
    for (const setting of manifest.settings) expect(declared).toContain(setting.key);
  });

  it('is named for what it does, and says what it connects to', () => {
    expect(manifest.name).not.toMatch(/gocardless/i);
    expect(manifest.description.fallback.startsWith('Connects to GoCardless.')).toBe(true);
  });
});
