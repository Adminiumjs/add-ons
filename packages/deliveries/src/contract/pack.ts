/** What an operator uploads: a package's files as the `.tgz` npm makes of them, and the hash Adminium holds it to. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

// @ts-expect-error a plain script of the repo, read as the release runs it
import { filesFor } from '../../../../scripts/tarball-shape.mjs';

export interface Bundle {
  key: string;
  version: string;
  buffer: Buffer;
  integrity: string;
}

function header(name: string, size: number): Buffer {
  const block = Buffer.alloc(512);
  const path = `package/${name}`;
  if (Buffer.byteLength(path) > 100) throw new Error(`a path too long for this small tar: ${path}`);
  block.write(path, 0);
  block.write('0000644\0', 100);
  block.write('0000000\0', 108);
  block.write('0000000\0', 116);
  block.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
  block.write('00000000000\0', 136);
  block.write('        ', 148);
  block.write('0', 156);
  block.write('ustar\0', 257);
  block.write('00', 263);
  const sum = block.reduce((total, byte) => total + byte, 0);
  block.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return block;
}

export function pack(key: string, version: string, files: Readonly<Record<string, Buffer | string>>): Bundle {
  const parts: Buffer[] = [];
  for (const [name, content] of Object.entries(files)) {
    const bytes = Buffer.from(content as string);
    parts.push(header(name, bytes.length), bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512));
  }
  const buffer = gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));
  return { key, version, buffer, integrity: `sha512-${createHash('sha512').update(buffer).digest('base64')}` };
}

/** A package as it was released. */
export function readBundle(path: string): Bundle {
  const buffer = readFileSync(path);
  const [, key, version] = /([a-z-]+)-(\d+\.\d+\.\d+)\.tgz$/.exec(path) ?? [];
  if (key === undefined || version === undefined) throw new Error(`no key and version in the name of ${path}`);
  return { key: key.replace(/^adminiumjs-add-on-/, ''), version, buffer, integrity: `sha512-${createHash('sha512').update(buffer).digest('base64')}` };
}

/** An add-on's folder as its release packs it; `version` packs it as another one, and `other` holds files said in place of its own. */
export function packAddOn(dir: string, version?: string, other: Readonly<Record<string, string>> = {}): Bundle {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Record<string, unknown> & { name: string; version: string };
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { key: string; version: string; compatibility: Record<string, unknown> };
  const read = (path: string): unknown => (existsSync(join(dir, path)) ? JSON.parse(readFileSync(join(dir, path), 'utf8')) : undefined);
  const as = version ?? pkg.version;
  const files: Record<string, Buffer | string> = {};
  const add = (path: string): void => {
    const at = join(dir, path);
    if (!existsSync(at)) return;
    if (statSync(at).isDirectory()) for (const name of readdirSync(at)) add(join(path, name));
    else files[relative(dir, at)] = readFileSync(at);
  };
  (filesFor(manifest, { read }) as string[]).forEach(add);
  const shipped = { ...pkg, name: pkg.name.replace(/^@adminium\//, '@adminiumjs/'), version: as };
  for (const own of ['devDependencies', 'scripts', 'private', 'heldBack']) delete (shipped as Record<string, unknown>)[own];
  Object.assign(files, other);
  files['package.json'] = JSON.stringify(shipped);
  // To try it on an Adminium older than it asks for, while the one it asks for is not out: `CONTRACT_NEEDS=0.4.15`.
  const needs = process.env['CONTRACT_NEEDS'];
  files['manifest.json'] = JSON.stringify({ ...manifest, version: as, ...(needs === undefined ? {} : { compatibility: { ...manifest.compatibility, minAdminiumVersion: needs } }) });
  return pack(manifest.key, as, files);
}
