/**
 * The contracts' Zod validators, copied from `@adminium/add-on-contracts`
 * alongside the types in `../contracts/`.
 *
 * THEY LIVE UNDER `testing/` RATHER THAN BESIDE THE TYPES for one reason: they
 * are the only part of a contract that needs a runtime dependency, and an
 * add-on's shipped bundle may take no runtime dependency the host does not
 * already have. Nothing outside `testing/` imports this module, `zod`
 * is a devDependency, and no add-on's `dist/` contains a byte of it.
 *
 * Both contracts' validators are in one file now. Design Studio and Canva
 * Import each carried the `artwork-source@1` half — one importing it from a
 * `testing/schemas.ts`, one declaring it inline inside its conformance suite —
 * and the delivery add-on carried the `shipping-carrier@1` half. Three files,
 * one upstream.
 */

import { z } from 'zod';

import { DOCUMENT_LOCALE_IDS, type DocumentLocaleId } from '../contracts/document-render.ts';
import {
  CANCEL_STATES,
  CUSTOMS_CONTENTS,
  HANDOVER_KINDS,
  SHIPMENT_DOCUMENT_KINDS,
  SHIPMENT_PURPOSES,
} from '../contracts/shipping-carrier.ts';

// ── artwork-source@1 ────────────────────────────────────────────────────────

export const jobSpecSchema = z
  .object({
    productKey: z.string().min(1),
    productLabel: z.string().min(1),
    trimWidthMm: z.number().positive(),
    trimHeightMm: z.number().positive(),
    bleedMm: z.number().min(0),
    sides: z.union([z.literal(1), z.literal(2)]),
    quantity: z.number().int().positive(),
  })
  .strict();

export const artworkRefSchema = z
  .object({
    fileId: z.string().min(1),
    source: z.string().min(1),
    widthMm: z.number().positive(),
    heightMm: z.number().positive(),
    bleedMm: z.number().min(0),
    dpi: z.number().positive(),
    pages: z.number().int().positive(),
    previewFileId: z.string().min(1).optional(),
  })
  .strict();

// ── shipping-carrier@1 ──────────────────────────────────────────────────────

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const decimalSchema = z.string().regex(/^\d+(\.\d+)?$/, 'must be an exact decimal string');
const countrySchema = z.string().regex(/^[A-Z]{2}$/, 'must be an ISO 3166-1 alpha-2 code');

export const parcelSchema = z
  .object({
    weightKg: z.number().positive(),
    lengthCm: z.number().positive(),
    widthCm: z.number().positive(),
    heightCm: z.number().positive(),
    contents: z.string().min(1),
  })
  .strict();

export const addressSchema = z
  .object({
    name: z.string().min(1),
    lines: z.array(z.string().min(1)).min(1),
    city: z.string().min(1),
    postcode: z.string().min(1),
    region: z.string().min(1).optional(),
    country: z.string().min(1),
    company: z.string().min(1).optional(),
    phone: z.string().min(1).optional(),
    email: z.string().min(1).optional(),
  })
  .strict();

export const rateSchema = z
  .object({
    code: z.string().min(1),
    service: z.string().min(1),
    amount: z.number().nonnegative(),
    amountDecimal: decimalSchema.optional(),
    currency: z.string().length(3),
    estimatedDelivery: z.string().regex(isoDate, 'estimatedDelivery must be an ISO date').optional(),
    estimatedDays: z.number().int().nonnegative().optional(),
    ref: z.string().min(1).optional(),
    expiresAt: z.string().min(1).optional(),
    carrier: z.string().min(1).optional(),
    carrierToken: z.string().min(1).optional(),
    handover: z.enum(HANDOVER_KINDS).optional(),
    tracked: z.boolean().optional(),
  })
  .strict();

export const orderRefSchema = z
  .object({
    reference: z.string().min(1),
    purpose: z.enum(SHIPMENT_PURPOSES).optional(),
    parcel: z.number().int().positive().optional(),
    rateRefs: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const customsItemSchema = z
  .object({
    description: z.string().min(1),
    quantity: z.number().int().positive(),
    unitValue: decimalSchema,
    currency: z.string().length(3),
    unitWeightKg: z.number().positive(),
    originCountry: countrySchema,
    hsCode: z.string().min(1).optional(),
    skuCode: z.string().min(1).optional(),
    manufacturerCode: z.string().min(1).optional(),
  })
  .strict();

export const customsDeclarationSchema = z
  .object({
    contents: z.enum(CUSTOMS_CONTENTS),
    signer: z.string().min(1),
    certified: z.literal(true),
    nonDelivery: z.enum(['return', 'abandon']),
    items: z.array(customsItemSchema).min(1),
  })
  .strict();

export const shipmentDocumentSchema = z
  .object({
    kind: z.enum(SHIPMENT_DOCUMENT_KINDS),
    mediaType: z.string().min(1).optional(),
  })
  .strict();

export const shipmentDocumentFileSchema = z
  .object({
    kind: z.enum(SHIPMENT_DOCUMENT_KINDS),
    mediaType: z.string().min(1),
    filename: z.string().min(1).optional(),
    bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength > 0, 'a document has bytes'),
  })
  .strict();

export const shipmentSchema = z
  .object({
    id: z.string().min(1),
    tracking: z.string().min(1),
    labelFileId: z.string().min(1),
    collectionFrom: z.string().min(1).optional(),
    collectionTo: z.string().min(1).optional(),
    rate: rateSchema,
    carrier: z.string().min(1).optional(),
    carrierToken: z.string().min(1).optional(),
    trackingUrl: z.string().regex(/^https:\/\/\S+$/, 'trackingUrl must be https').optional(),
    test: z.boolean().optional(),
    documents: z.array(shipmentDocumentSchema).optional(),
  })
  .strict()
  .refine((s) => (s.collectionFrom === undefined) === (s.collectionTo === undefined), {
    message: 'a collection window has both ends or neither',
    path: ['collectionTo'],
  });

export const trackEventSchema = z
  .object({
    at: z.string().min(1),
    place: z.string().min(1).optional(),
    status: z.string().min(1),
    description: z.string().min(1),
  })
  .strict();

export const cancelResultSchema = z
  .object({
    state: z.enum(CANCEL_STATES),
    reference: z.string().min(1).optional(),
    carrierMessage: z.string().min(1).optional(),
    amountDecimal: decimalSchema.optional(),
    currency: z.string().length(3).optional(),
  })
  .strict();

export const carrierCredentialCheckSchema = z.discriminatedUnion('outcome', [
  z
    .object({
      outcome: z.literal('ok'),
      mode: z.enum(['live', 'test']),
      accountFingerprint: z.string().min(1).optional(),
      carriers: z.array(z.string().min(1)),
    })
    .strict(),
  z.object({ outcome: z.literal('refused'), carrierMessage: z.string().min(1).optional() }).strict(),
  z.object({ outcome: z.literal('unreachable') }).strict(),
]);

export const recoveryResultSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('found'), shipment: shipmentSchema, duplicates: z.array(shipmentSchema).max(50).optional() }).strict(),
  z.object({ outcome: z.literal('not-bought'), carrierMessage: z.string().min(1).optional() }).strict(),
  z.object({ outcome: z.literal('no-match') }).strict(),
]);

// ── product-personalizer@1 ──────────────────────────────────────────────────

export const zoneSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    kind: z.enum(['text-line', 'text-block', 'image', 'colour']),
    shape: z
      .object({
        type: z.enum(['rect', 'ellipse']),
        xMm: z.number(),
        yMm: z.number(),
        wMm: z.number().positive(),
        hMm: z.number().positive(),
      })
      .strict(),
    constraints: z
      .object({
        maxChars: z.number().int().positive().optional(),
        fonts: z.array(z.string().min(1)).optional(),
        minSizeMm: z.number().positive().optional(),
        maxSizeMm: z.number().positive().optional(),
        palette: z.array(z.string().min(1)).optional(),
      })
      .strict(),
    finish: z.enum(['engraved', 'raised', 'printed', 'painted']),
    perAngle: z.record(
      z.string(),
      z
        .object({
          xPct: z.number(),
          yPct: z.number(),
          wPct: z.number(),
          hPct: z.number(),
          skewDeg: z.number().optional(),
        })
        .strict(),
    ),
  })
  .strict();

export const templateSchema = z
  .object({
    productKey: z.string().min(1),
    angles: z
      .array(
        z
          .object({
            id: z.string().min(1),
            label: z.string().min(1),
            fileId: z.string().min(1),
          })
          .strict(),
      )
      .min(1),
    zones: z.array(zoneSchema),
  })
  .strict();

export const personalizationSchema = z
  .object({
    templateId: z.string().min(1),
    values: z.record(z.string(), z.string()),
    font: z.string().min(1).optional(),
    sizeMm: z.number().positive().optional(),
    finish: z.enum(['engraved', 'raised', 'printed', 'painted']).optional(),
  })
  .strict();

// ── document-render@1 ───────────────────────────────────────────────────────

/**
 * The eight compiled locales, as a validator that requires ALL of them and
 * refuses a ninth. `.strict()` is doing both jobs: a provider that forgot
 * Czech and a provider that invented `es-ES` fail the same way, which is what
 * keeps Studio's profile editor from rendering either a raw slot id or a
 * language nothing else in the product speaks.
 */
export const localizedTextSchema = z
  .object(
    Object.fromEntries(DOCUMENT_LOCALE_IDS.map((id) => [id, z.string().min(1)])) as Record<
      DocumentLocaleId,
      z.ZodString
    >,
  )
  .strict();

export const documentKindSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]*$/, 'kind id must be kebab-case'),
    label: localizedTextSchema,
    formats: z.array(z.enum(['html', 'pdf'])).min(1),
    paper: z.array(z.enum(['a4', 'letter', 'receipt-80mm'])).min(1),
    coverage: z.enum(['ascii', 'winansi', 'all']),
  })
  .strict();

const outlineSlotShape = {
  id: z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/, 'slot id must be an identifier'),
  label: localizedTextSchema,
  help: localizedTextSchema.optional(),
  type: z.enum([
    'text',
    'text[]',
    'date',
    'email',
    'money',
    'percent',
    'currency',
    'number',
    'collection',
    'qr',
    'picture',
  ]),
  required: z.boolean(),
  default: z.enum(['sequence', 'connection', 'setting', 'now', 'pay-link']).optional(),
};

/** A `qr` slot's value, as the host makes it (the engine's `documentQrValueSchema`). */
export const documentQrValueSchema = z
  .object({
    text: z.string().min(1).max(64),
    // Version 1 (21 modules) to version 40 (177), square.
    modules: z.array(z.string().regex(/^[01]+$/)).min(21).max(177),
    png: z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/),
  })
  .strict()
  .refine((value) => value.modules.every((row) => row.length === value.modules.length), {
    message: 'a QR code is square: as many modules in each row as there are rows',
    path: ['modules'],
  });

/**
 * A `picture` slot's value, as the host hands it over (the engine's
 * `documentPictureValueSchema`): a PNG or a JPEG as a data URL, and its size.
 */
export const documentPictureValueSchema = z
  .object({
    mediaType: z.enum(['image/png', 'image/jpeg']),
    dataUrl: z.string().regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/),
    width: z.number().int().min(1).max(8192),
    height: z.number().int().min(1).max(8192),
  })
  .strict()
  .refine((value) => value.dataUrl.startsWith(`data:${value.mediaType};base64,`), {
    message: 'the data URL holds the picture of the kind it names',
    path: ['dataUrl'],
  });

/**
 * One column of a `collection`. A column is never itself a collection (it
 * has no `columns`), and never a picture: a list of a thousand lines is no
 * place to read a thousand files.
 */
export const outlineLeafSlotSchema = z
  .object(outlineSlotShape)
  .strict()
  .refine((slot) => slot.type !== 'picture', {
    message: 'a collection column is never a picture',
    path: ['type'],
  });

/**
 * Two levels, and the third is refused. `OutlineSlot.columns` is typed as a
 * full slot list, which would admit a collection of collections; nothing maps
 * one, no renderer draws one, and Studio has no row for one — so the validator
 * catches it here rather than letting it render as an empty table later.
 */
export const outlineSlotSchema = z
  .object({ ...outlineSlotShape, columns: z.array(outlineLeafSlotSchema).optional() })
  .strict();

export const documentOutlineSchema = z.object({ slots: z.array(outlineSlotSchema) }).strict();

export const renderedDocumentSchema = z
  .object({
    format: z.enum(['html', 'pdf']),
    filename: z.string().min(1),
    mediaType: z.string().min(1),
    bytes: z.instanceof(Uint8Array),
    locale: z.string().min(2),
    warnings: z.array(z.string()),
    original: z.object({ format: z.string().min(1), profile: z.string().min(1).optional() }).strict().optional(),
    number: z.string().min(1).max(60).optional(),
  })
  .strict();
