// Loading of the content files. No DOM and no Node imports.

/**
 * Load all content. `readJson(path)` returns the parsed JSON of a path relative to the content
 * directory, or a promise of it. The result is { topics, core, lexicons }:
 * - topics: the topics of topics.json in learning order, each with `card` (or null), `items`
 *   (its sentences in file order; the first 6 are the introduction set) and `written`.
 *   A topic with no card and no sentences is not written yet: `written` is false.
 * - core: the core lexicon. lexicons: the pack lexicons by pack name.
 */
export async function loadContent(readJson) {
  const [topicList, core] = await Promise.all([readJson('topics.json'), readJson('lexicon/core.json')]);
  const names = [...new Set(topicList.map((topic) => topic.pack))];
  const loaded = await Promise.all(names.flatMap((name) => [readJson(`packs/${name}.json`), readJson(`lexicon/${name}.json`)]));
  const packs = {};
  const lexicons = {};
  names.forEach((name, i) => {
    packs[name] = loaded[2 * i];
    lexicons[name] = loaded[2 * i + 1];
  });
  const topics = topicList.map((topic) => {
    const pack = packs[topic.pack];
    const card = Object.hasOwn(pack.cards, topic.id) ? pack.cards[topic.id] : null;
    const items = pack.items.filter((item) => item.t === topic.id);
    return { ...topic, card, items, written: card !== null || items.length > 0 };
  });
  return { topics, core, lexicons };
}

const indexes = new WeakMap();

/** The sentence with an id as { item, topic }, or null when the content has no such sentence. */
export function findSentence(content, id) {
  if (!indexes.has(content)) {
    indexes.set(content, new Map(content.topics.flatMap((topic) => topic.items.map((item) => [item.id, { item, topic }]))));
  }
  return indexes.get(content).get(id) ?? null;
}

/** The lexicons to search for a sentence of a pack, in look-up order: the pack's own, then core. */
export function lexiconsFor(content, pack) {
  return [content.lexicons[pack], content.core];
}
