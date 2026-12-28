/** A package's files as the `.tgz` npm makes of them, and the hash Adminium holds it to. */
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

export interface Bundle {
  key: string;
  version: string;
  buffer: Buffer;
  integrity: string;
  /** An add-on with tables of its own: the apps it is attached to. */
  attachTo?: readonly string[];
}

function header(name: string, size: number): Buffer {
  const block = Buffer.alloc(512);
  block.write(`package/${name}`, 0);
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

export function pack(manifest: { key: string; version: string }, files: Readonly<Record<string, string>>): Bundle {
  const parts: Buffer[] = [];
  for (const [name, content] of Object.entries({ 'manifest.json': JSON.stringify(manifest), ...files })) {
    const bytes = Buffer.from(content);
    parts.push(header(name, bytes.length), bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512));
  }
  const buffer = gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));
  return { key: manifest.key, version: manifest.version, buffer, integrity: `sha512-${createHash('sha512').update(buffer).digest('base64')}` };
}
