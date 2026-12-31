/**
 * LABELS FOR SHELVES AND PALLETS, ON PAPER.
 *
 * Each carries its code twice: large, for whoever walks past, and as bars
 * (Code 128, set B) for a scanner. The sheet is a page of its own with its own
 * sizes in millimetres, printed from a frame, so nothing of the dashboard is
 * on the paper.
 *
 * A code with a letter the bars have no sign for is printed large, without
 * bars: bars that read as another code would be worse than none.
 */

/** Bar, space, bar, space, bar, space: the widths of every sign, by its value. 104 opens set B, 106 closes. */
const SIGNS =
  '212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232233111';
const sign = (value: number): string => SIGNS.slice(value * 6, value * 6 + 6);

/** The bars of a code as widths, bar first and in turn; null when set B cannot write it. */
export function widthsOf(code: string): number[] | null {
  const values = [...code].map((letter) => (letter.codePointAt(0) ?? 0) - 32);
  if (values.length === 0 || values.some((value) => value < 0 || value > 94)) return null;
  const check = values.reduce((sum, value, index) => sum + value * (index + 1), 104) % 103;
  return [...[104, ...values, check, 106].map(sign).join(''), '2'].map(Number);
}

const QUIET = 10;

/** The bars drawn: one path, as wide as its box. */
export function barsOf(code: string): string {
  const widths = widthsOf(code);
  if (widths === null) return '';
  let x = QUIET;
  let path = '';
  widths.forEach((width, index) => {
    if (index % 2 === 0) path += `M${String(x)} 0h${String(width)}v40h-${String(width)}z`;
    x += width;
  });
  return `<svg viewBox="0 0 ${String(x + QUIET)} 40" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true"><path d="${path}"/></svg>`;
}

export interface Label {
  code: string;
  /** Under the code: the hall and the place. */
  under: string;
}
/** A sheet of fourteen to cut or peel, or one label on each piece of a roll. */
export type Paper = 'sheet' | 'roll';

const safe = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const COMMON = `*{box-sizing:border-box}body{margin:0;color:#000;background:#fff;font-family:Arial,"Noto Sans",sans-serif}
.l{overflow:hidden;display:flex;flex-direction:column;justify-content:center;text-align:center;break-inside:avoid}
.l b{display:block;font-weight:800;line-height:1.05;white-space:nowrap;direction:ltr}.l svg{display:block;width:100%}.l span{display:block;font-size:9pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
const SHEET = `@page{size:A4;margin:15mm 6mm}body{display:grid;grid-template-columns:99mm 99mm}.l{height:38mm;padding:2mm 6mm}.l svg{height:13mm;margin:1mm 0}`;
const ROLL = `@page{size:100mm 50mm;margin:0}.l{height:50mm;width:100mm;padding:3mm 5mm;break-after:page}.l:last-child{break-after:auto}.l svg{height:18mm;margin:1.5mm 0}`;

/** How large a code can stand on its label: the longer it is, the smaller. */
const sizeOf = (code: string): number => Math.min(34, Math.max(11, Math.floor(400 / Math.max(1, code.length))));

export function labelPage(title: string, labels: readonly Label[], paper: Paper): string {
  const body = labels.map((label) => `<div class="l"><b style="font-size:${String(sizeOf(label.code))}pt">${safe(label.code)}</b>${barsOf(label.code)}<span>${safe(label.under)}</span></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${safe(title)}</title><style>${COMMON}${paper === 'sheet' ? SHEET : ROLL}</style></head><body>${body}</body></html>`;
}

/** Prints the page from a frame nobody sees, and takes the frame away again. */
export function printPage(html: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const frame = document.createElement('iframe');
  frame.style.display = 'none';
  frame.src = url;
  frame.onload = () => {
    frame.contentWindow?.print();
    // Some browsers go on while the question is still open: the page is kept until long after.
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.appendChild(frame);
}
