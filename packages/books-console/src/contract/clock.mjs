/**
 * Preloaded into the contract's server: its clock starts at `CONTRACT_NOW`
 * and runs on from there, and moves again when the contract says so (a
 * SIGUSR2, the new moment in `CONTRACT_CLOCK_FILE`), so an evening
 * without a clock-out comes round in a test.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const target = Number(process.env.CONTRACT_NOW);
if (Number.isFinite(target)) {
  const RealDate = Date;
  let offset = target - RealDate.now();
  const now = () => RealDate.now() + offset;
  /** How far this clock is ahead, for whoever asks a clock that did not move. */
  globalThis.contractAhead = () => offset;
  const file = process.env.CONTRACT_CLOCK_FILE;
  process.on('SIGUSR2', () => {
    const [at, turn] = readFileSync(file, 'utf8').trim().split(' ');
    offset = Number(at) - RealDate.now();
    writeFileSync(`${file}.done`, turn);
  });
  globalThis.Date = class extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(now());
      else super(...args);
    }
    static now() {
      return now();
    }
  };
}
