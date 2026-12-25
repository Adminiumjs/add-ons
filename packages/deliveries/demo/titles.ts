/** The names of the pages in the menu, by their English ones: from the add-on's own word files, where a language has one. */
const files = import.meta.glob<Record<string, string>>('../translations/manifest/*.json', { eager: true, import: 'default' });

export default function titles(locale: string): Readonly<Record<string, string>> {
  const english = files['../translations/manifest/en-US.json'] ?? {};
  const own = files[`../translations/manifest/${locale}.json`] ?? {};
  return Object.fromEntries(Object.entries(english).map(([key, words]) => [words, own[key] ?? words]));
}
