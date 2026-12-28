/** WHAT THE CODE MAY NOT WRITE ITSELF: marks between words that every language writes its own way, and names outside a piece of their own. */
import ts from 'typescript';

/** Quotation marks, arrows with a direction, full-width marks; or a comma, colon or point that ends a stretch of words. */
const MARK = /[“”„«»‘→←‹›，、。：；؛،]|[,;:]\s|^\s*[.!]\s*$|\w\.\s/;
/** Between two tags the space after it may stand on the next line. `${hours}:${minutes}` is a time, and the same in every language. */
const MARK_AT_THE_END = /[,;:]$/;
/** What a piece of JSX is called when it is the name of somebody or something people named. */
const NAME = /(^|\.|\?\.|!\.)(name|short|full|jobName|note\.text|tablet\.label|reason|why)!?(\s*\?\?\s*''\s*)?$|^(nameOf|placeOf|placeName|jobNameOf|whoIs|nameIn)\(/;

export interface Found {
  line: number;
  text: string;
}

const parse = (file: string, code: string): ts.SourceFile => ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const lineOf = (source: ts.SourceFile, node: ts.Node): number => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;

/** Whether text at this place is shown: between tags, in a template beside a value, or what a list is put together with. */
function shown(node: ts.Node): string | null {
  if (ts.isJsxText(node)) return node.text.trim() === '' ? null : node.text;
  if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) return node.text;
  return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ? node.text : null;
}

/** Calls whose text no person reads, or whose English stands beside its key. */
const isWords = (node: ts.Node): boolean => ts.isCallExpression(node) && /(^|\.)(t|current)$/.test(node.expression.getText());
const isQuiet = (node: ts.Node): boolean =>
  ts.isImportDeclaration(node) ||
  ts.isThrowStatement(node) ||
  ts.isTypeNode(node) ||
  (ts.isCallExpression(node) && (/\.(split|includes|startsWith|endsWith|replace|replaceAll|indexOf|lastIndexOf|get|post|patch|delete|call|has|match)$/.test(node.expression.getText()) || node.expression.kind === ts.SyntaxKind.SuperKeyword));

/** Marks written into the code of a screen. */
export function marksIn(file: string, code: string): Found[] {
  const source = parse(file, code);
  const out: Found[] = [];
  const walk = (node: ts.Node): void => {
    if (isWords(node)) return (node as ts.CallExpression).arguments.slice(2).forEach(walk);
    if (isQuiet(node)) return;
    const text = shown(node);
    if (text !== null && (MARK.test(text) || (ts.isJsxText(node) && MARK_AT_THE_END.test(text.trim())))) out.push({ line: lineOf(source, node), text: text.trim().slice(0, 60) });
    ts.forEachChild(node, walk);
  };
  walk(source);
  return out;
}

/** A key of React's, the marker of a place in a sentence, or words that are only looked through. */
function isAside(node: ts.Node): boolean {
  if (ts.isTemplateExpression(node.parent) && node.parent.head.text === '⟦') return true;
  for (let at: ts.Node | undefined = node; at !== undefined && !ts.isStatement(at); at = at.parent) if ((ts.isJsxAttribute(at) && at.name.getText() === 'key') || (ts.isCallExpression(at) && at.expression.getText() === 'plain')) return true;
  return false;
}

/** Names drawn as bare text, or put into a stretch of words without `kept`: in a line from right to left "Tom R." shows its point on the wrong side. */
export function bareNamesIn(file: string, code: string): Found[] {
  const source = parse(file, code);
  const out: Found[] = [];
  const values = (node: ts.Expression): ts.Expression[] => (ts.isConditionalExpression(node) ? [...values(node.whenTrue), ...values(node.whenFalse)] : ts.isParenthesizedExpression(node) ? values(node.expression) : [node]);
  const walk = (node: ts.Node): void => {
    if (ts.isJsxExpression(node) && node.expression !== undefined && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      const around = ts.isJsxElement(node.parent) ? node.parent.openingElement.tagName.getText() : '';
      if (around !== 'bdi' && around !== 'Own' && around !== 'option' && around !== 'style')
        for (const value of values(node.expression)) if (/^name$|^names$/.test(value.getText()) || NAME.test(value.getText())) out.push({ line: lineOf(source, value), text: value.getText().slice(0, 60) });
    }
    if (ts.isTemplateSpan(node) && NAME.test(node.expression.getText()) && !isAside(node)) out.push({ line: lineOf(source, node), text: node.expression.getText().slice(0, 60) });
    ts.forEachChild(node, walk);
  };
  walk(source);
  return out;
}
