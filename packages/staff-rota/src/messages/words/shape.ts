/** What a mail says, in one language. `{{…}}` is filled in by Adminium when it goes. */
export interface Mail {
  subject: string;
  heading: string;
  text: string;
}
export interface Said {
  /** The screens a mail sends somebody to, spelled as the menu spells them (`translations/manifest/`). */
  pages: { me: string; requests: string; clearUp: string; payFile: string };
  /** Whoever has an account looks there … */
  look: string;
  lookRequests: string;
  lookClearUp: string;
  lookPayFile: string;
  /** … and whoever has none asks their lead. */
  paper: string;
  askLead: string;
  /** Under a mail somebody may do without. */
  enough: string;
  week: Mail & { open: string };
  changed: Mail;
  changedSoon: Mail;
  open: Mail;
  swap: Mail;
  decide: Mail;
  yes: Mail;
  no: Mail;
  missing: Mail;
  hours: Mail;
  hoursNo: Mail;
  clearUp: Mail & { missing: string; look: string; unclocked: string; corrections: string; requests: string; weeks: string };
  payFile: Mail & { file: string };
}
