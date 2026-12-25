/** The languages the pages themselves are written in: only those are offered. */
const held = new Set<string>(['en-US']);
export const sectionTags = {
  add: (tags: readonly string[]): void => tags.forEach((tag) => held.add(tag)),
  all: (): readonly string[] => [...held],
};
