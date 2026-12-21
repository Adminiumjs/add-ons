/**
 * WHETHER A DELIVERY CAME FROM GOCARDLESS. Pure.
 *
 * `Webhook-Signature` is the HMAC-SHA256 of the exact bytes received, in hex,
 * keyed with the endpoint's secret. It is compared in constant time. It
 * carries no time, so an old delivery sent again verifies: that is why an
 * event only ever says what to read again, never how something stands.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

export function signatureOf(rawBody: string, secret: string): string {
  return createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

export function signatureMatches(rawBody: string, header: string | undefined, secret: string): boolean {
  if (secret === '' || header === undefined || !/^[0-9a-f]{64}$/i.test(header)) return false;
  return timingSafeEqual(Buffer.from(signatureOf(rawBody, secret), 'hex'), Buffer.from(header, 'hex'));
}
