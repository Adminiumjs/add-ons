/** A section of this package's words in every language: `scripts/words/vite-plugin.mjs` reads it from `translations/`. */
declare module '*.section' {
  const words: Readonly<Record<string, Readonly<Record<string, string>>>>;
  export default words;
}
