# @adminium/add-on-forms

## 1.0.71

## 1.0.70

## 1.0.69

## 1.0.68

## 1.0.67

## 1.0.66

## 1.0.65

## 1.0.64

## 1.0.63

## 1.0.62

## 1.0.61

## 1.0.60

## 1.0.59

## 1.0.58

## 1.0.57

## 1.0.56

### Patch Changes

- dc1b355: Health questions, a new kind of form for an installed app that asks its people about their health. The builder writes the questions and their consent, whose version goes up when its words change, and shows the rules nobody can switch off. The answers are kept by Adminium in a special table of their own that no role of this add-on reads: the Answers tab says how many there are and nothing else. Needs Adminium 0.4.9, and the whole add-on with it: an older Adminium keeps the release it has.

## 1.0.55

## 1.0.54

### Patch Changes

- 06dcecf: Licensed under MIT from this version.

## 1.0.53

### Patch Changes

- 1fa9a22: An app's role may be given an update of a form, of what the builder writes — its questions, settings, name, link name and state — so a teacher publishes the quiz they made. A quiz is reached only through the app's own rows (its maker's until a lesson links it), never through Forms' own roles, so a teacher whose app grants the forms for reading alone could read and make a quiz but publish none: an update answered as a row that is not there. The app grants the update through its own course's rows to fix that. The answer key, pass mark and pools are never in these rows.

## 1.0.52

### Patch Changes

- 6631c40: An app's role may read a form's questions: `forms` lets an app's grant read `definition` and `published` beside its name and state, so a teacher of a course app links the quiz they just made to a lesson and exports its questions. The answer key, the pass mark and the pools stay in Adminium's own store, never in those rows: no grant, export or public read carries them.

## 1.0.51

## 1.0.50

## 1.0.49

## 1.0.48

### Patch Changes

- c94394f: Quizzes: a form of kind `quiz` for an app's lessons, with points, an answer key, a pass mark and pools kept by Adminium apart from the form; the answers tab lists each go by its score, number, pass and essay waiting; an app opens a quiz from a lesson and the builder leads back to it, or makes a new one for it. Needs Adminium 0.4.0-rc.16.

## 1.0.47

## 1.0.46

## 1.0.45

## 1.0.44

## 1.0.43

### Patch Changes

- d4647bb: A form may be written in any language this server has (Settings → Languages), not only the eight Adminium ships: the builder's language button lists the server's languages, named in themselves, and a new form starts in the reader's language when the server has it. Needs Adminium 0.3.99, which serves a form in such a language.
- c6fce32: Forms & surveys carries its words in a `translations/` folder, where an Adminium that reads it lets the people who run it change them. Its screens and manifest say the same words in the same eight languages as before.

## 1.0.42

## 1.0.41

## 1.0.40

## 1.0.39

## 1.0.38

## 1.0.37

### Patch Changes

- 4bb04fd: Forms opens its forms, invitations and answers to the app roles that grant them again, which 1.0.33 had closed. An app's role reads what a form is and where it stands, who was asked about which row and when, and when an answer came and what it became; never an address, a name, a person, a token or the answers themselves.

## 1.0.36

## 1.0.35

## 1.0.34

### Patch Changes

- 7660736: On a survey with "Link answers to names" off, the Invitations screen says that a person answered and shows no date. Adminium keeps no answering time for these invitations, so that an answer cannot be matched to the person it came from. A record's Survey tab now says Answered or Not yet for every survey, with no date; a named survey's exact date stays on its Invitations screen.
- e2b7270: Google reviews, a new add-on: a business's own Google reviews, loaded in the visitor's browser in a sandboxed page, never stored. Offers sells packs online (`voucher-sale-online@1`), sends a gift card on a date, and lets a signed-in customer read and spend what they hold without a code in the browser. Forms has a fifth hide reason, "The author asked", and the fourth now reads "Names someone who isn't on our team". Holiday Calendars attaches to Bookings.

## 1.0.33

### Patch Changes

- 98c620f: Forms keeps customers' reviews. A reviews table of its own (stars, title, words, the name shown, waiting, published or hidden with a reason, and the shop's reply) and the totals of each thing reviewed, counted from the published reviews by Adminium. An app takes a review through its own `review` word; its roles read and moderate their app's reviews only; its pages read the published reviews (ten a page, newest first, by the thing) and the totals through the app's own key. Needs Adminium 0.3.68.

## 1.0.32

## 1.0.31

### Patch Changes

- 9a97ad2: Forms: after sending, a form can go to one of your own landing pages ("Go to a landing page"), picked from the live pages of a landing pages add-on installed beside it. The form keeps the page by its key, so a new address or host never breaks it; Publish says so when the page is not live. Offered with a live landing page; forms stored before read as they always did. Forms now needs Adminium 0.3.65 or newer: an older one refuses a form that ends on a landing page.

## 1.0.30

### Patch Changes

- 4ef8848: Forms now needs Adminium 0.3.42 or newer, the first release that judges a survey's consent on the person it goes to rather than on the invitation row.
- b3721e6: Forms: on Adminium 0.3.64 or newer the answers list follows new answers as they are written, and the builder's blocked cards say when this server cannot tell whether visitors come through a proxy or a load balancer (they would see "not available" until the server trusts it). An older Adminium shows both as before.

## 1.0.29

## 1.0.28

## 1.0.27

## 1.0.26

## 1.0.25

## 1.0.24

## 1.0.23

## 1.0.22

## 1.0.21

## 1.0.20

## 1.0.19

## 1.0.18

### Patch Changes

- 806631b: The starting rows of the `holidays` table (`seeds/holidays.json`) now ship in the Holiday Calendars package. 1.0.16 and 1.0.17 left the file out, so installing it, alone or with an app that includes it, stopped at the seeds stage (`APP_INSTALL_INCOMPLETE`). Every package now ships each file its manifest names, read from the manifest itself. Forms, Inventory and Offers ship the same files as before; their package lists the one sample file by name instead of the whole `seeds` folder.

## 1.0.17

## 1.0.16

### Patch Changes

- 9c9a52f: Built and tested against the published Adminium 0.3.43 packages (manifest, add-on contracts, public client, tokens, i18n and the dashboard's parts). Nothing changes for a shop.

## 1.0.15

### Patch Changes

- Forms & surveys: forms and surveys whose pages Adminium draws for strangers, with answers, results and survey invitations.
