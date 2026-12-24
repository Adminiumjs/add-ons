import { describe, expect, it } from 'vitest';
import { validateManifest } from '@adminiumjs/manifest';
import manifest from '../manifest.json' with { type: 'json' };
describe('x', () => { it('is valid', () => { const r = validateManifest(manifest); expect(r.ok ? [] : r.issues.map((i) => `${i.path}: ${i.message}`)).toEqual([]); }); });
