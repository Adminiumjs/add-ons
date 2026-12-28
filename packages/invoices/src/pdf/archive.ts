/**
 * What turns an invoice's PDF into an ARCHIVE file with the invoice inside:
 * PDF/A-3, conformance B, in the shape ZUGFeRD and Factur-X agree on.
 *
 * The file is described twice. People see the page; a machine reads the XMP
 * packet written here, which says that the file is an archive one, that an
 * e-invoice is attached, what it is called and which rules it follows. The
 * names in it are the standard's own, down to the space in `EN 16931`: a
 * reader compares them as text.
 *
 * Only the server half reaches this file, because of the fonts it brings.
 */
import { BOLD, BOLD_CENTRAL, REGULAR, REGULAR_CENTRAL, SRGB } from './archive-assets.ts';
import type { EmbeddedFont, Seal } from './seal.ts';

/** The name the attached invoice has to have. */
export const ATTACHED_AS = 'factur-x.xml';

function bytesOf(base64: string): Uint8Array {
  const text = atob(base64);
  const out = new Uint8Array(text.length);
  for (let at = 0; at < text.length; at += 1) out[at] = text.charCodeAt(at);
  return out;
}

const fontOf = (font: Omit<EmbeddedFont, 'data'> & { readonly data: string }): EmbeddedFont => ({ ...font, data: bytesOf(font.data) });

export interface SealInput {
  readonly xml: Uint8Array;
  /** What the document is called: "Invoice INV-0042". */
  readonly title: string;
  readonly author: string;
  /** The instant the document is drawn at, ISO 8601: the subject's own. */
  readonly at: string;
}

export function sealFor({ xml, title, author, at }: SealInput): Seal {
  // A whole second in UTC: both places that say it, the packet and the attachment, then agree.
  const second = new Date(at).toISOString().slice(0, 19);
  return {
    fonts: { regular: { winansi: fontOf(REGULAR), central: fontOf(REGULAR_CENTRAL) }, bold: { winansi: fontOf(BOLD), central: fontOf(BOLD_CENTRAL) } },
    colours: { data: bytesOf(SRGB.data), length: SRGB.length },
    description: new TextEncoder().encode(packet(title, author, `${second}Z`)),
    attachment: { name: ATTACHED_AS, about: title, mediaType: 'text/xml', data: xml, at: `D:${second.replace(/\D/g, '')}Z` },
    id: fingerprint(xml),
  };
}

/** Sixteen bytes that change with the invoice: four sums (FNV-1a) from four starts. Told apart, not kept secret. */
function fingerprint(data: Uint8Array): string {
  return [0x811c9dc5, 0x1000193, 0x9e3779b9, 0x85ebca6b]
    .map((start) => {
      let sum = start;
      for (const byte of data) sum = Math.imul(sum ^ byte, 0x1000193) >>> 0;
      return sum.toString(16).padStart(8, '0');
    })
    .join('');
}

const escaped = (value: string): string =>
  [...value.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]!)].filter((character) => character >= ' ').join('');

const FX = 'urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#';

/** The four facts about the attached invoice, each with what it means: an archive file explains every name that is not the format's own. */
const FACTS: readonly (readonly [string, string, string])[] = [
  ['DocumentType', 'INVOICE', 'The type of the hybrid document in capital letters, e.g. INVOICE or ORDER'],
  ['DocumentFileName', ATTACHED_AS, 'The name of the embedded XML document'],
  ['Version', '1.0', 'The actual version of the standard applying to the embedded XML document'],
  ['ConformanceLevel', 'EN 16931', 'The conformance level of the embedded XML document'],
];

function packet(title: string, author: string, at: string): string {
  const facts = FACTS.map(([name, value]) => `<fx:${name}>${value}</fx:${name}>`).join('');
  const explained = FACTS.map(
    ([name, , meaning]) =>
      `<rdf:li rdf:parseType="Resource"><pdfaProperty:name>${name}</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>${meaning}</pdfaProperty:description></rdf:li>`,
  ).join('');
  const creator = author === '' ? '' : `<dc:creator><rdf:Seq><rdf:li>${escaped(author)}</rdf:li></rdf:Seq></dc:creator>`;
  return (
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>\n' +
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>' +
    `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escaped(title)}</rdf:li></rdf:Alt></dc:title>${creator}</rdf:Description>` +
    `<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreateDate>${at}</xmp:CreateDate><xmp:ModifyDate>${at}</xmp:ModifyDate><xmp:CreatorTool>Adminium</xmp:CreatorTool></rdf:Description>` +
    `<rdf:Description rdf:about="" xmlns:fx="${FX}">${facts}</rdf:Description>` +
    '<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">' +
    `<pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource"><pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema><pdfaSchema:namespaceURI>${FX}</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix><pdfaSchema:property><rdf:Seq>${explained}</rdf:Seq></pdfaSchema:property></rdf:li></rdf:Bag></pdfaExtension:schemas>` +
    '</rdf:Description></rdf:RDF></x:xmpmeta>\n<?xpacket end="w"?>'
  );
}
