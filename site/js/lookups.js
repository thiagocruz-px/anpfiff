// Counts of the words that the learner looked up before answering. No DOM and no Node imports.

/**
 * The progress after one look-up of a word before the answer. `token` is a word of
 * sentenceTokens or a tile: its `key` is the word to count, and its gloss is kept for the word
 * list. A token without a gloss is not counted. Only the counts change, never a box or a due day.
 */
export function countLookup(progress, token) {
  if (!token.gloss) return progress;
  const n = Object.hasOwn(progress.lookups, token.key) ? progress.lookups[token.key].n : 0;
  const { meaning, note } = token.gloss;
  return { ...progress, lookups: { ...progress.lookups, [token.key]: { n: n + 1, meaning, note } } };
}

/** The words looked up `min` times or more as [{ word, count, meaning, note }], the most looked-up first. */
export function frequentWords(progress, min = 3) {
  return Object.entries(progress.lookups)
    .filter(([, entry]) => entry.n >= min)
    .map(([word, { n, meaning, note }]) => ({ word, count: n, meaning, note }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, 'de'));
}
