# Media

One place for the pictures, short videos and PDFs a business uses in its
posts, banners and brochures: the ones people upload themselves, and the ones
made for them. Each keeps its words with it: a title, alt text for a picture,
a caption (a post's text, or a description) and tags.

Media works on its own, with nothing connected. It adds one table and one page
to the dashboard, and reaches no address but the dashboard's own.

## What it keeps

One table, `media` (created as `media_media`):

| Column | What it holds |
|---|---|
| `title` | A short name, required (up to 200 characters). |
| `file` | One file: a picture (PNG, JPEG, WebP, GIF), a video (MP4, WebM) or a PDF, up to 100 MiB. |
| `kind` | `picture`, `video` or `document`, set from the file's type when it is uploaded. |
| `alt` | What a picture shows, for people who cannot see it (up to 200 characters). |
| `caption` | A social post's text, or a description (up to 2,200 characters). |
| `tags` | Tags, written with commas between them (`spring, window`). |
| `made_with_ai` | Whether AI made it; `false` unless what made it says so. The page shows it and never changes it. |
| `source` | What made it, such as a preset's id; empty for an upload. |
| `for_table`, `for_record` | The record it was made for, when it was made for one. |
| `created_at`, `updated_at` | Stamped by Adminium. |

The file column takes the kinds above and nothing else, and 100 MiB is the
most a column of mixed kinds may say. The install's own file settings still
hold every upload, and the owner may set them lower. A picture is kept without
what a camera writes beside it (the place it was taken, the device).

## The Media page

Under **Library → Media**:

- a gallery, newest first: a picture shows itself, a video and a PDF show their
  icons, and what AI made is marked;
- **Show** (all, pictures, videos, documents), a **Tag** list read from the
  newest 200 items with tags, and a search by title;
- **Upload** takes one or several files: each makes its row, with a title from
  the file's name and its kind from its type, and the file is put in it
  through the data kit's upload. A file of another kind, or over 100 MB, is
  turned away before anything is written; a file the server refuses leaves no
  row behind;
- an item opens in a sheet: its title, alt text (pictures only), caption and
  tags to change; "Made with AI" when it was; what made it and what for;
  **Download**, **Copy link** (a link that opens for people signed in to this
  Adminium) and **Delete**, which asks first.

A person who may read media but not change it sees the same page with nothing
to change. The words are in English, German, French, Danish, Czech, Arabic and
Chinese (simplified and traditional).

## Who may use it

The add-on's **Media manager** role reads, adds, changes and deletes media and
opens the page. An app's own roles may be given `read` of the table, and no
more.

## For what makes media

Anything that makes a picture, a video or a PDF for a business (a design tool,
a video maker) may keep it here as a row of this table: `made_with_ai` set when
AI made it, `source` saying what made it, and `for_table` with `for_record`
naming the record it was made for.

## Development

    npm run build      # the words, the types, then dist/pages/media.js
    npm run typecheck
    npm test

Needs Adminium 0.4.0 or later.
