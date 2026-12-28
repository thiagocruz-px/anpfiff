// Look-up of the English meaning of a word. No DOM and no Node imports.

/** "meaning | grammar note" as { meaning, note }; note is '' when the gloss has none. */
export function parseGloss(value) {
  const [meaning, note = ''] = value.split('|');
  return { meaning: meaning.trim(), note: note.trim() };
}

/**
 * The key of a sentence's `g` that applies to a token, or null. A key with the occurrence
 * (der@2) wins over the bare word, and the form as written wins over the lower-case form.
 */
export function glossKey(token, g = {}) {
  const lower = token.word.toLowerCase();
  const keys = [`${token.word}@${token.n}`, `${lower}@${token.n}`, token.word, lower];
  return keys.find((key) => Object.hasOwn(g, key)) ?? null;
}

/**
 * The form under which the lexicons hold a word: as written when a lexicon has that form, or
 * else in lower case when a lexicon has that. So Heute at the start of a sentence is heute,
 * and Datei stays Datei. A word that no lexicon has stays as written.
 */
export function lexiconForm(word, lexicons) {
  const lower = word.toLowerCase();
  const held = (form) => lexicons.some((lexicon) => Object.hasOwn(lexicon, form));
  return !held(word) && held(lower) ? lower : word;
}

/**
 * The gloss of a token as { meaning, note }. The order is the sentence's `g`, then each of
 * `lexicons` (the pack's own, then core); in a lexicon the form as written comes before the
 * lower-case form. "#name" in `g` picks that named variant from the first entry that has it.
 * Without a gloss the result is { error }: 'missing' (no entry), 'unpicked' (the first entry has
 * variants and `g` picks none; `names` lists the variants) or 'pick' (no entry has the variant `name`).
 */
export function findGloss(token, g, lexicons) {
  const forms = new Set([token.word, token.word.toLowerCase()]);
  const entries = lexicons.flatMap((lexicon) => [...forms].filter((form) => Object.hasOwn(lexicon, form)).map((form) => lexicon[form]));
  const key = glossKey(token, g);
  if (key !== null && !g[key].startsWith('#')) return parseGloss(g[key]);
  if (key !== null) {
    const name = g[key].slice(1);
    const entry = entries.find((e) => typeof e === 'object' && Object.hasOwn(e, name));
    return entry ? parseGloss(entry[name]) : { error: 'pick', name };
  }
  if (entries.length === 0) return { error: 'missing' };
  if (typeof entries[0] === 'string') return parseGloss(entries[0]);
  return { error: 'unpicked', names: [...new Set(entries.flatMap((e) => (typeof e === 'object' ? Object.keys(e) : [])))] };
}
