/**
 * THE CUSTOMISER'S TABLES.
 *
 * A customisable product has four things the shop sets up and one thing the
 * customer makes:
 *
 * - a **base** (what gets customised: a flat page, a flat piece, a kit of
 *   pieces, a 3D-printed item), with the **pieces** of a kit and the
 *   **areas** where a customer may add words or a logo;
 * - **ready-made designs** on a base, each made of **parts** the shop locks or
 *   lets the customer change, within its rules;
 * - the **fonts**, **palettes** and **colours** those rules offer;
 * - the **priced features** a design may use ("Your own logo"). Their prices
 *   are the app's: each is an option row of the app's own, priced like any
 *   other option, and naming the feature by its code;
 * - the customer's **design**: which ready-made design or base it starts
 *   from and what they chose, kept as data (never a picture), and the
 *   **versions** the shop proofs and makes from.
 *
 * One install may run two shop apps on one Customiser. Every table but the
 * settings row carries `app`, the key of the app a row is for, and the public
 * entries are held to it.
 *
 * Sizes are millimetres throughout. A part's own text sizes are in its rules,
 * in the unit its kind of base uses (points on a page, millimetres on a piece).
 */
import { SIDES, W, w, type Words } from './words.ts';

type Column = Record<string, unknown>;
type Table = Record<string, unknown>;

const pk: Column = { ref: 'id', type: 'int', role: 'pk' };
const col = (ref: string, type: string, label: Words, extra: Column = {}): Column => ({ ref, type, ...extra, label });
const choice = (ref: string, values: Record<string, Words>, label: Words, extra: Column = {}): Column => ({
  ref,
  type: 'enum',
  enum: Object.keys(values),
  ...extra,
  rules: { ...((extra['rules'] as Column | undefined) ?? {}), enumLabels: { labels: values } },
  label,
});
const mm = (ref: string, label: Words, extra: Column = {}): Column => col(ref, 'decimal', label, { scale: 2, ...extra, rules: { validation: { min: 0, max: 5000 } } });
const app: Column = col('app', 'text', W.app, { maxLength: 40, nullable: true });
const position: Column = col('position', 'int', W.position, { default: 0 });
const name = (maxLength = 120): Column => col('name', 'text', W.name, { maxLength });
const link = (ref: string, references: string, label: Words, nullable = true): Column => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}), label });
const side: Column = choice('side', SIDES, W.side, { nullable: true });
const box = [col('x_mm', 'decimal', W.left, { scale: 2, nullable: true }), col('y_mm', 'decimal', W.top, { scale: 2, nullable: true }), mm('w_mm', W.width, { nullable: true }), mm('h_mm', W.height, { nullable: true })];
const rules = (label: Words = W.rules): Column => col('rules', 'json', label, { nullable: true });
const both = (one: Words, many: Words) => ({ label: one, labelPlural: many });

/** The ten megabytes a customer's own file may be, as the comps say ("up to 10 MB"). */
export const CUSTOMER_FILE_BYTES = 10 * 1024 * 1024;
/** An outline, a piece or a font the shop uploads: up to 2 MB, as the comps say and Adminium serves them. */
export const SHOP_FILE_BYTES = 2 * 1024 * 1024;
/** A shop's 3D model: up to 30 MB, the most Adminium serves a visitor (a model's cap). */
export const MODEL_FILE_BYTES = 30 * 1024 * 1024;
/** A never-ordered design is let go this many days after it last changed. */
export const DESIGN_KEEP_DAYS = 90;

export function tables(): Table[] {
  return [
    {
      ref: 'settings',
      ...both(w('Customiser settings'), w('Customiser settings')),
      columns: [
        pk,
        choice(
          'length_unit',
          { mm: w('Millimetres'), in: w('Inches') },
          w('Sizes shown in'),
          { default: 'mm' },
        ),
        col('default_bleed_mm', 'decimal', w('Bleed on a new page (mm)'), { scale: 2, default: 3, rules: { validation: { min: 0, max: 20 } } }),
        col('default_safe_mm', 'decimal', w('Safe line on a new page (mm)'), { scale: 2, default: 4, rules: { validation: { min: 0, max: 50 } } }),
        col('one_colour_threshold', 'int', w('Where light becomes dark, to start with (%)'), { default: 50, rules: { validation: { min: 1, max: 99 } } }),
        col('smallest_line_mm', 'decimal', w('Thinnest line the machine keeps (mm)'), { scale: 2, default: 0.2, rules: { validation: { min: 0, max: 5 } } }),
        col('min_dpi', 'int', w('Sharpness a picture needs at its printed size (dpi)'), { default: 150, rules: { validation: { min: 50, max: 1200 } } }),
      ],
    },
    {
      ref: 'bases',
      keyField: 'name',
      ...both(W.base, w('Bases')),
      columns: [
        pk,
        app,
        name(),
        choice(
          'kind',
          {
            page: w('A flat page'),
            piece: w('A flat piece'),
            kit: w('A kit of pieces'),
            printed: w('A 3D-printed item'),
          },
          w('Kind of base'),
        ),
        mm('width_mm', W.width),
        mm('height_mm', W.height),
        mm('depth_mm', w('Depth (mm)'), { nullable: true }),
        mm('corner_mm', w('Corner radius (mm)'), { nullable: true }),
        mm('bleed_mm', w('Bleed (mm)'), { nullable: true }),
        mm('safe_mm', w('Safe line (mm)'), { nullable: true }),
        col('sides', 'int', w('Sides'), { nullable: true, rules: { validation: { min: 1, max: 2 } } }),
        // The priced feature a design takes when it uses the second side ("Print the back").
        link('back_feature_id', 'features', w('What a second side costs')),
        col('material', 'text', w('Material'), { maxLength: 80, nullable: true }),
        mm('thickness_mm', w('Thickness (mm)'), { nullable: true }),
        // The piece's outline: an SVG Adminium cleans as it is stored, served to every visitor of a published base.
        col('outline_file', 'text', w('The outline'), { maxLength: 64, nullable: true, rules: { file: { accept: ['svg'], maxBytes: SHOP_FILE_BYTES } } }),
        // The model shoppers turn (a kit put together, or a printed item's lighter preview): a GLB with everything inside it, served to every visitor of a published base.
        col('model_file', 'text', w('The 3D model'), { maxLength: 64, nullable: true, rules: { file: { accept: ['glb'], maxBytes: MODEL_FILE_BYTES } } }),
        // A 3D-printed item's model the printer gets (an STL or a 3MF): the shop's own file, never served to a visitor; its 3MF is made from it.
        col('print_file', 'text', w('The model to print'), { maxLength: 64, nullable: true, rules: { file: { accept: ['stl', '3mf'], maxBytes: MODEL_FILE_BYTES } } }),
        /*
         * The faces of the model the shop marked to carry words or a logo, each
         * kept as the model's own numbers (its mesh, its plane, its size) so it
         * lands on the same spot each time the model is read: one list, written
         * and replaced with the model it belongs to. An area names its face by
         * its code (`base_areas.face`).
         */
        col('faces', 'json', w('Marked faces'), { nullable: true }),
        /*
         * What this base offers every part and area on it: the fonts (by family)
         * and the finishes (by colour code) the shop switched on for it in the
         * set-up's "Fonts & finishes" step. An area or a part offers some of these.
         */
        col('offered', 'json', w('Fonts and finishes offered'), { nullable: true }),
        choice(
          'state',
          {
            draft: w('Not offered yet'),
            published: w('Offered for customising'),
          },
          w('Offered', { 'zh-CN': '提供状态', 'zh-TW': '提供狀態' }),
          { default: 'draft' },
        ),
        position,
      ],
    },
    {
      // The pieces of a kit, each cut flat from its own outline. The 3D side of a kit comes later; its key columns are here now.
      ref: 'base_pieces',
      keyField: 'name',
      unique: [['base_id', 'code']],
      ...both(W.piece, w('Pieces')),
      columns: [
        pk,
        app,
        link('base_id', 'bases', W.base, false),
        col('code', 'text', w('Piece number'), { maxLength: 16 }),
        name(),
        mm('width_mm', W.width),
        mm('height_mm', W.height),
        col('layers', 'json', w('Layers'), { nullable: true }),
        // The customer's pictures the file could not carry (a logo sent as a PNG, a JPEG or a PDF): `[{column, kind}]`, engraved from the customer's own file.
        col('left_out', 'json', w('Left out of the file'), { nullable: true }),
        // The piece's cleaned SVG, served to every visitor as the base's is.
        col('file', 'text', w('The piece’s outline'), { maxLength: 64, nullable: true, rules: { file: { accept: ['svg'], maxBytes: SHOP_FILE_BYTES } } }),
        position,
      ],
    },
    {
      // Where a customer may add words or a logo: on a page's side, a piece, or a face the shop marked on a model.
      ref: 'base_areas',
      keyField: 'name',
      unique: [['base_id', 'code']],
      ...both(W.area, w('Areas')),
      columns: [
        pk,
        app,
        link('base_id', 'bases', W.base, false),
        col('code', 'text', W.key, { maxLength: 40 }),
        name(),
        side,
        link('piece_id', 'base_pieces', W.piece),
        col('face', 'text', w('Marked face'), { maxLength: 40, nullable: true }),
        choice(
          'shape',
          { rect: w('Rectangle'), oval: w('Oval') },
          w('Shape'),
          { default: 'rect' },
        ),
        ...box,
        choice(
          'takes',
          {
            words: w('Words'),
            logo: w('A logo'),
            both: w('Both'),
          },
          w('What it takes'),
          { default: 'words' },
        ),
        col('required', 'bool', W.required, { default: false }),
        rules(),
        link('feature_id', 'features', W.feature),
        position,
      ],
    },
    {
      // A shop's ready-made design. Its own table, apart from customers' designs: anyone may read these, and nobody may read those.
      ref: 'ready_designs',
      keyField: 'name',
      ...both(W.readyDesign, w('Ready-made designs')),
      columns: [
        pk,
        app,
        link('base_id', 'bases', W.base, false),
        name(),
        col('tags', 'json', w('Gallery filters'), { nullable: true }),
        col('layouts', 'json', w('Layout choices'), { nullable: true }),
        choice(
          'state',
          {
            draft: w('Hidden'),
            published: w('Shown to customers'),
          },
          w('Shown'),
          { default: 'draft' },
        ),
        col('preview_file', 'text', w('Preview picture'), { maxLength: 64, nullable: true, semantic: 'image', rules: { file: { accept: ['png', 'jpeg', 'webp'], maxBytes: 2 * 1024 * 1024 } } }),
        position,
      ],
    },
    {
      // The parts of a ready-made design: each the shop's (locked) or the customer's to change within its rules.
      ref: 'ready_parts',
      keyField: 'name',
      ...both(w('Part'), w('Parts')),
      columns: [
        pk,
        app,
        link('ready_design_id', 'ready_designs', W.readyDesign, false),
        col('code', 'text', W.key, { maxLength: 40 }),
        name(),
        choice(
          'kind',
          {
            text: w('Words'),
            picture: w('A picture or logo'),
            colour: w('A colour'),
            choice: w('A choice'),
            shape: w('A shape'),
          },
          w('Kind of part'),
        ),
        col('locked', 'bool', w('Set by the shop'), { default: false }),
        col('required', 'bool', W.required, { default: false }),
        side,
        col('layout', 'text', w('Layout'), { maxLength: 40, nullable: true }),
        link('area_id', 'base_areas', W.area),
        link('piece_id', 'base_pieces', W.piece),
        ...box,
        rules(),
        col('value', 'json', w('What it starts as'), { nullable: true }),
        link('feature_id', 'features', W.feature),
        position,
      ],
    },
    {
      // Typefaces a design may offer: the open-licence starter set Adminium writes at install, and the shop's own.
      ref: 'fonts',
      keyField: 'name',
      ...both(w('Font'), w('Fonts')),
      columns: [
        pk,
        app,
        col('family', 'text', w('Font family'), { maxLength: 80 }),
        name(80),
        col('style', 'text', w('Style'), { maxLength: 40, nullable: true }),
        col('weights', 'text', w('Weights'), { maxLength: 40, nullable: true }),
        col('licence', 'text', w('Licence'), { maxLength: 120 }),
        col('starter', 'bool', w('In the starter set'), { default: false }),
        mm('smallest_mm', w('Smallest size that still reads (mm)'), { nullable: true }),
        // The WOFF2 file, served to every visitor through the fonts entry's assets.
        col('file', 'text', w('Font file'), { maxLength: 64, nullable: true, rules: { file: { accept: ['woff2'], maxBytes: SHOP_FILE_BYTES } } }),
        col('active', 'bool', W.active, { default: true }),
      ],
    },
    {
      // A set of colours or finishes a part may offer: a design's own (Paper, Ink, Accent) or the shop's (the colours it prints in).
      ref: 'palettes',
      keyField: 'name',
      ...both(w('Palette'), w('Palettes')),
      columns: [
        pk,
        app,
        link('ready_design_id', 'ready_designs', W.readyDesign),
        choice(
          'kind',
          {
            colours: w('Colours'),
            finishes: w('Finishes'),
          },
          w('Kind'),
          { default: 'colours' },
        ),
        // What a part's rules and a design's choices name it by ("pla", "harbour").
        col('code', 'text', W.key, { maxLength: 40 }),
        name(80),
        position,
      ],
    },
    {
      ref: 'palette_colours',
      keyField: 'name',
      unique: [['palette_id', 'code']],
      ...both(w('Colour'), w('Colours', { 'ar-EG': 'الألوان' })),
      columns: [
        pk,
        app,
        link('palette_id', 'palettes', w('Palette'), false),
        col('code', 'text', W.key, { maxLength: 40 }),
        choice(
          'role',
          {
            paper: w('Paper'),
            ink: w('Ink'),
            accent: w('Accent'),
          },
          w('Role in the design'),
          { nullable: true },
        ),
        name(80),
        col('hex', 'text', w('Colour value'), { maxLength: 7, rules: { validation: { minLength: 7, maxLength: 7 } } }),
        position,
      ],
    },
    {
      // What costs more ("Your own logo", "Engrave both sides"). The app's paid rows name it by its code; the price is the app's.
      ref: 'features',
      keyField: 'name',
      unique: [['app', 'code']],
      ...both(W.feature, w('Priced features')),
      columns: [pk, app, col('code', 'text', W.code, { maxLength: 40 }), name(), col('active', 'bool', W.active, { default: true })],
    },
    {
      /*
       * A customer's design, kept as data: what it starts from and what they
       * chose, never a picture. Its `code` is what the app's order line looks
       * it up by; its private link is mailed, never shown. A design nobody
       * ordered goes 90 days after its last change, with its files.
       */
      ref: 'designs',
      ...both(w('Customer’s design'), w('Customers’ designs')),
      columns: [
        pk,
        app,
        col('code', 'text', w('Design code'), { maxLength: 24, unique: true, nullable: true, rules: { code: { length: 16 } } }),
        col('link_token', 'text', w('Private link'), { maxLength: 16, unique: true, nullable: true, rules: { code: { length: 16, hiddenFromStaff: true } } }),
        col('format', 'int', w('Saved in format'), { default: 1, rules: { validation: { min: 1, max: 99 } } }),
        link('ready_design_id', 'ready_designs', W.readyDesign),
        link('base_id', 'bases', W.base),
        /*
         * What the customer chose: the words, colours and choices the shop makes
         * the thing from. Personal: it may hold a name, a number, an address.
         * A guest who found their order again still reads it by the design's
         * code: a 16-character code read through the shop's own sign-in is
         * proof enough for Adminium to show personal columns. A shop app finds,
         * exports and erases it with its customer as a copy of their details
         * (`people.copies`, `holds: "details"`).
         */
        col('values', 'json', w('What the customer chose'), { nullable: true, rules: { personal: true } }),
        // A customer's own files, uploaded from the editor: a logo as a drawing (SVG, kept only as cleaned), a PDF or a picture; a photo as a picture.
        col('logo_file', 'text', w('The customer’s logo'), { maxLength: 64, nullable: true, rules: { personal: true, file: { accept: ['svg', 'pdf', 'png', 'jpeg'], maxBytes: CUSTOMER_FILE_BYTES, upload: { kinds: ['svg', 'pdf', 'png', 'jpg'], maxBytes: CUSTOMER_FILE_BYTES } } } }),
        col('photo_file', 'text', w('The customer’s photo'), { maxLength: 64, nullable: true, rules: { personal: true, file: { accept: ['png', 'jpeg'], maxBytes: CUSTOMER_FILE_BYTES, upload: { kinds: ['png', 'jpg'], maxBytes: CUSTOMER_FILE_BYTES } } } }),
        choice(
          'state',
          {
            draft: w('Saved'),
            ordered: w('Ordered'),
          },
          w('State'),
          { default: 'draft' },
        ),
        col('email', 'text', w('E-mail for the link'), { maxLength: 254, nullable: true, rules: { personal: true, normalize: 'email', validation: { format: 'email' } } }),
        col('created_at', 'timestamptz', w('Saved at'), { role: 'created_at' }),
        // Named as Adminium knows a row's last change, so every change stamps it (and the 90 days start again).
        col('updated_at', 'timestamptz', w('Last changed'), { role: 'updated_at' }),
      ],
      expire: { after: 'updated_at', days: DESIGN_KEEP_DAYS, unless: { column: 'state', equals: 'ordered' } },
    },
    {
      // The snapshot an order line makes, and the proof the shop sends of it: numbered, never changed by the customer.
      ref: 'design_versions',
      // A link to a version (a file's, an app's) names it by its number, never by the first text column (the app).
      keyField: 'version',
      unique: [['design_id', 'version']],
      ...both(w('Design version'), w('Design versions')),
      columns: [
        pk,
        app,
        link('design_id', 'designs', w('Design'), false),
        // 1, 2, 3 … per design. A plain number, not a running one: a table a posting writes into carries no number without gaps.
        col('version', 'int', w('Version'), { rules: { validation: { min: 1, max: 999 } } }),
        col('values', 'json', w('What it was made from'), { nullable: true, rules: { personal: true } }),
        col('proof_file', 'text', w('Proof'), { maxLength: 64, nullable: true, rules: { file: { accept: ['png', 'jpeg', 'pdf'], maxBytes: 25 * 1024 * 1024 } } }),
        col('note', 'text', w('Note'), { maxLength: 500, nullable: true }),
        col('made_by_id', 'text', w('Made by'), { maxLength: 36, nullable: true, rules: { stamp: { set: 'user-id', on: 'create' } } }),
        col('made_at', 'timestamptz', w('Made at'), { role: 'created_at', default: 'now' }),
        // The posting that made it, for the version an order line snapshots when it orders the design; empty for one the shop made.
        link('receipt_id', 'postings', W.receipt),
      ],
    },
    {
      /*
       * THE FILES THE SHOP MAKES FROM A VERSION: the print PDF of each side,
       * the laser's SVG of each piece. Made in the shop's browser from the
       * version's data, stored here, downloaded from the order line's panel.
       * The proof is the version's own (`proof_file`).
       */
      ref: 'version_files',
      keyField: 'name',
      ...both(w('Production file'), w('Production files')),
      columns: [
        pk,
        app,
        link('version_id', 'design_versions', w('Design version'), false),
        choice(
          'kind',
          {
            print: w('Print file'),
            machine: w('File for the machine'),
          },
          w('Kind of file'),
        ),
        name(160),
        // What the file is, in a line: "111 × 81 mm page · trim 85 × 55 · 3 mm bleed · crop marks", "Shop sign · 110 × 40 mm".
        col('about', 'text', w('What it is'), { maxLength: 240, nullable: true }),
        // What the file holds, as chips: the laser's layers (CUT, SCORE, ENGRAVE), or a 3MF's parts (MODEL, WORDS RAISED); none for a print file.
        col('layers', 'json', w('Layers'), { nullable: true }),
        // The customer's pictures the file could not carry (a logo sent as a PNG, a JPEG or a PDF): `[{column, kind}]`, engraved from the customer's own file.
        col('left_out', 'json', w('Left out of the file'), { nullable: true }),
        col('file', 'text', w('File'), { maxLength: 64, nullable: true, rules: { file: { accept: ['pdf', 'svg', '3mf'], maxBytes: 100 * 1024 * 1024 } } }),
        position,
        col('made_at', 'timestamptz', w('Made at'), { role: 'created_at', default: 'now' }),
      ],
    },
    {
      /*
       * THE POSTINGS AN APP'S ORDER LINES MADE INTO THE CUSTOMISER: one row a
       * phase, written by Adminium alone (a ledger's receipts). A line that
       * orders a design posts it here, and the design's version is the answer.
       */
      ref: 'postings',
      ...both(w('Posting'), w('Postings')),
      columns: [
        pk,
        col('source_table', 'text', w('From table'), { maxLength: 96, rules: { tableRef: true } }),
        col('source_row', 'text', w('From row'), { maxLength: 64 }),
        col('source_line', 'text', w('From line'), { maxLength: 64 }),
        col('line_table', 'text', w('Lines table'), { maxLength: 96, rules: { tableRef: true } }),
        col('ledger', 'text', w('Ledger'), { maxLength: 40 }),
        col('action', 'text', w('Action'), { maxLength: 40 }),
        col('posting', 'text', w('Posting', { 'ar-EG': 'القيد' }), { maxLength: 40 }),
        choice('phase', { reserve: w('Held'), post: w('Posted'), reverse: w('Given back') }, w('Phase')),
        col('round', 'int', w('Round')),
        choice('state', { planned: w('Worked out'), unplanned: w('To work out') }, w('State')),
        col('rows', 'int', w('Rows')),
        col('add_on_version', 'text', w('Add-on version'), { maxLength: 32 }),
        choice('origin', { staff: w('Staff'), public: w('A customer'), system: w('Adminium') }, w('Made by', { 'de-DE': 'Ausgelöst von', 'fr-FR': 'Origine', 'da-DK': 'Udløst af', 'cs-CZ': 'Původ', 'ar-EG': 'المصدر', 'zh-CN': '来源', 'zh-TW': '來源' })),
        col('by', 'text', w('By'), { maxLength: 64 }),
        col('at', 'timestamptz', w('At')),
        col('held_until', 'timestamptz', w('Held until'), { nullable: true }),
      ],
    },
  ];
}
