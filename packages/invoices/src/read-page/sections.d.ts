/** A section of this package's words in every language: `scripts/words/vite-plugin.mjs` reads it from `translations/`. */
declare module '*.section' {
  const words: Readonly<Record<string, Readonly<Record<string, string>>>>;
  export default words;
}

/** The reading of a file as a script for a worker: `scripts/reader-code.mjs` builds it. */
declare module 'virtual:reader-code' {
  const code: string;
  export default code;
}
