# Forms & surveys

Forms your website visitors fill in, and surveys you send your customers after
a job. Each answer can become a row in one of your tables, or simply be kept.

Adminium draws every form a visitor sees, checks every answer and keeps it:
no code of this add-on runs for a visitor, and nothing is fetched from
anywhere else.

## What it keeps

- **Forms and surveys**: the questions in up to eight languages, what an answer
  becomes, who is told, the limits, and the version visitors are shown, frozen
  when it is published.
- **Answers**, written by Adminium alone. Staff read them and delete them;
  nobody types one in.
- **Files** a visitor sent with an answer, opened by staff only.
- **Invitations** to a survey, each mailed with a link of its own for the
  Surveys purpose, and the mails themselves.
- **How long answers are kept**: 24 months unless the owner sets another time.
- **Reviews** customers write of what they bought or booked, in a table of
  their own: the stars, a title and words, the name shown ("Priya R."), and
  whether the review waits, is published or is hidden (always with a reason).
  Staff of the app it was written in publish, hide and reply; nobody edits or
  deletes one. Beside them, the **review totals** of each thing reviewed and of
  each app: how many, the stars in all, and how many of each, counted from the
  published reviews only.

## How an app uses it

An app opens one of its tables to forms in its own manifest (a public entry
under the key `forms`), naming the columns an answer may fill. The builder
lists only those tables. A survey is sent by an automation rule's step, which
writes an invitation; Adminium mails it.

An app takes reviews with the `review` word on the table of the rows reviewed
(an order line, a visit), saying what the row is about and when it may be
reviewed; Adminium checks the row is the visitor's and writes the review
itself. Its own roles read and moderate the reviews through `roles[].tables`,
each held to that app's own reviews. A shop's pages read the published reviews
and the totals through two public reads under the app's own key: a thing's
reviews ten at a time, newest first, and the totals of every thing on a page in
one read. Needs Adminium 0.3.68 or later.

## Quizzes

A quiz is a third kind of form, made for an app's lesson. Its questions are the
form's (one choice, several choices, short text, number, long text), each with
its points; its answer key, pass mark and pools are kept by Adminium apart from
the form, read and written through Adminium's key route, and never served by a
forms page, an export or a role of this add-on. Once a student has started, the
questions and the key are locked: "Make a copy" changes them. Its answers tab
lists each go handed in, scored by Adminium: the score, the go's number, the
pass and an essay waiting for a teacher. A teacher sees the quizzes of the
courses the app gives them, and no other; this add-on's own roles see none.
An app's role may be given a read of the forms with their questions
(`definition`, and the `published` version a student answers): a teacher
links a quiz they just made to a lesson, or exports its questions. It may be
given an update too, of what the builder writes (the questions, settings,
name, link name and state), so a teacher publishes the quiz they made: a quiz
is reached only through the app's own rows (its maker's, until a lesson links
it), never through this add-on's own roles. The answer key, the pass mark and
the pools are never in those rows, so no grant, export or public read carries
them.

An app opens a quiz from a lesson at

    /add-ons/forms/forms/quizzes/<key>?from=<path>&context=<words>

and the builder names the lesson ("Opened from: …") with a way back to `from`,
a path of the dashboard (anything else is dropped). For a lesson with no quiz
yet, `/add-ons/forms/forms/quizzes/new?from=<path>&context=<words>&title=<words>`
makes a draft quiz when the person says so and goes back to `from` with
`form=<key>` added, for the app to link it. Needs Adminium 0.4.0-rc.16 or later.

## Health questions

Health questions are a fourth kind, made for one installed app that asks its
people about their health. Adminium asks them, keeps the answers and deletes
them; no code of this add-on ever holds one.

- They are answered inside the app, by somebody signed in with a proved mailbox
  or by a child's guardian, under a consent of their own. The forms page never
  serves them.
- The answers are in a special table of their own (`health_answers`), not among
  the other answers. No role of this add-on reads it, whoever holds it: the
  Answers tab says how many there are and nothing else, and each look at that
  figure is written down.
- Nobody is told of an answer, and it becomes no row. It is in no export, search,
  mail or summary, and the assistant is shown none.
- They are deleted when the consent is taken back, some days after the last thing
  in the app that held them ended, and months after they were last confirmed. The
  app says how many.
- New words of the consent are a new version, and everybody is asked again.

Whoever runs the server, or holds a backup of its database, can still read them
there. The guide is
[Health questions and other special data](https://docs.adminium.dev/guides/apps/health-questions/).

They need Adminium 0.4.9, and so does this add-on from the release that brings
them: an older Adminium keeps the release it has.

## Its screens

One page in the Library, **Forms**: the forms and the surveys as cards or as a
list, and each one's questions, share tab and answers or results. A generated
page holds how long answers are kept.

It attaches to every app and works with none: a form can keep its answers
without becoming a row anywhere.
