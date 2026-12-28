// A small content set and helpers for the tests of the learning logic. Not a test file.
import { loadContent } from '../site/js/content.js';

const CONTEXTS = ['daily', 'it', 'fb'];
/** The 18 places of a topic in file order: the introduction set, 2 per context, then 4 more per context. */
const places = [...CONTEXTS.flatMap((c) => [[c, 1], [c, 2]]), ...CONTEXTS.flatMap((c) => [3, 4, 5, 6].map((n) => [c, n]))];
const sentences = (t, make) => places.map(([c, n], k) => ({ id: `${t}.${c}.0${n}`, t, c, why: 'Eight words are the least that why needs.', ...make(k + 1) }));
const topic = (id, group, pack) => ({ id, title: id, de: id, group, mode: group === 'a2x' ? 'recognise' : 'produce', pack });
const card = { rule: 'Ten words are the least that a rule may have.', contrast: 'Five words at the least.' };
const opts = { der: 'Nominative; the ball is the object.', dem: 'Dative; sehen takes the accusative.' };
/** The last sentence of a1-order starts with a name and has a second part after a full stop. */
const twoParts = { de: 'Anna spielt. Heute spielt Anna nicht.', en: 'Anna plays. Today Anna does not play.', bad: { 'Anna spielt. Heute Anna spielt nicht.': 'The verb must be second.' } };

const files = {
  'topics.json': [topic('a1-soon', 'a1', 'p-1'), topic('a1-gap', 'a1', 'p-1'), topic('a1-order', 'a1', 'p-1'), topic('a2x-extra', 'a2x', 'p-2')],
  'lexicon/core.json': { ich: 'I', wir: 'we', heute: 'today', nicht: 'not', den: { 'akk-m': 'the | masculine, accusative', 'dat-pl': 'the | plural, dative' } },
  'lexicon/p-1.json': { sehe: 'see | ich-form of sehen', Ball: 'ball | der Ball, Bälle', spielt: 'plays | er/sie/es-form of spielen', Anna: 'Anna' },
  'lexicon/p-2.json': { sehen: 'see | wir-form of sehen', Ball: 'ball | der Ball, Bälle' },
  'packs/p-1.json': {
    pack: 'p-1',
    cards: { 'a1-gap': card, 'a1-order': card },
    items: [
      ...sentences('a1-gap', (k) => ({ de: `Ich sehe {den} Ball ${k}.`, en: `I see ball ${k}.`, cue: 'the', opts, g: { den: '#akk-m' } })),
      ...sentences('a1-order', (k) => (k === 18 ? twoParts : { de: `Heute spielt Anna ${k}.`, en: `Anna plays today ${k}.`, bad: { [`Heute Anna spielt ${k}.`]: 'The verb must be second.' }, alt: [`Anna spielt heute ${k}.`] })),
    ],
  },
  'packs/p-2.json': {
    pack: 'p-2',
    cards: { 'a2x-extra': card },
    items: sentences('a2x-extra', (k) => ({ de: `Wir sehen {den} Ball ${k}.`, en: `We see ball ${k}.`, cue: 'the', opts, g: { den: '#akk-m' } })),
  },
};

/**
 * The content of the tests, in learning order: a1-soon (not written yet), a1-gap (18 gap
 * sentences), a1-order (18 word-order sentences) and a2x-extra (18 gap sentences, "recognise").
 */
export const content = await loadContent((file) => structuredClone(files[file]));

/** The sentence ids of a topic in file order; the first 6 are its introduction set. */
export const ids = (topicId) => content.topics.find((t) => t.id === topicId).items.map((item) => item.id);

/** The progress with sentences put into boxes: `list` is a list of ids, all in `box` and due on `due`. */
export function put(progress, list, box, due) {
  return { ...progress, boxes: { ...progress.boxes, ...Object.fromEntries(list.map((id) => [id, { box, due }])) } };
}

/** The progress with a topic introduced on `day`: its introduction set is in `box` and due on `due`. */
export function known(progress, topicId, day, box, due) {
  return { ...put(progress, ids(topicId).slice(0, 6), box, due), introduced: { ...progress.introduced, [topicId]: day } };
}

/** A random source that gives the same numbers on every run. */
export function seeded(seed = 1) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** A store for the tests: getItem and setItem, as localStorage has them. */
export function memoryStore() {
  const data = new Map();
  return { getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => void data.set(key, String(value)) };
}
