/** Where each step of the driver's page is. The phone's own back button goes one step back, never out of the round. */
export const MY = '/add-ons/deliveries/deliveries-my-round';
const under = (...parts: readonly string[]): string => [MY, ...parts.map(encodeURIComponent)].join('/');

export const to = {
  home: MY,
  waiting: under('waiting'),
  round: (run: string): string => under('round', run),
  start: (run: string): string => under('round', run, 'start'),
  van: (run: string): string => under('round', run, 'van'),
  fault: (run: string): string => under('round', run, 'fault'),
  load: (run: string): string => under('round', run, 'load'),
  finish: (run: string): string => under('round', run, 'finish'),
  stop: (run: string, stop: string, ...step: readonly string[]): string => under('round', run, 'stop', stop, ...step),
};
/** The parts of an address after the page's own. */
export const partsOf = (splat: string | undefined): string[] => {
  const all = (splat ?? '').split('/').filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
  return all[0] === 'deliveries-my-round' ? all.slice(1) : all;
};
