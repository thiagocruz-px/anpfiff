// The exercise for a sentence at each step of the ladder. No DOM and no Node imports.
import { accepted, sameWords } from './answer.js';
import { findSentence, lexiconsFor } from './content.js';
import { findGloss, lexiconForm } from './gloss.js';
import { shuffle } from './random.js';
import { stepOf } from './schedule.js';
import { isNumber, parseGap, tokenize } from './text.js';

/**
 * The words of a sentence for the page: the tokens of tokenize (`gap` marks the tested form),
 * each with `gloss`, { meaning, note } or null for punctuation and numbers, and `key`, the
 * word that countLookup counts a look-up under (Heute counts as heute).
 */
export function sentenceTokens(content, item) {
  const lexicons = lexiconsFor(content, findSentence(content, item.id).topic.pack);
  return tokenize(item.de).map((token) => {
    const gloss = token.word && !isNumber(token.word) ? findGloss(token, item.g, lexicons) : { error: 'none' };
    return { ...token, gloss: gloss.error ? null : gloss, key: gloss.error ? null : lexiconForm(token.word, lexicons) };
  });
}

/** The tokens with one empty token in place of the gap, so that nothing shows the tested form before the answer. */
function hideGap(tokens) {
  const first = tokens.findIndex((token) => token.gap);
  const last = tokens.findLastIndex((token) => token.gap);
  const blank = { lead: tokens[first].lead, word: '', trail: tokens[last].trail, n: 0, gap: true, gloss: null, key: null };
  return [...tokens.slice(0, first), blank, ...tokens.slice(last + 1)];
}

/**
 * The word tiles of a word-order sentence as [{ word, gloss, key }], never in a correct order.
 * A tile has no punctuation, and the first word of a sentence loses its capital letter unless
 * the lexicon holds it with one, so that the tiles do not show which word comes first.
 */
function tilesOf(content, item, random) {
  const lexicons = lexiconsFor(content, findSentence(content, item.id).topic.pack);
  const tiles = [];
  let atStart = true;
  for (const { lead, word, trail, gloss, key } of sentenceTokens(content, item)) {
    if (word) tiles.push({ word: atStart ? lexiconForm(word, lexicons) : word, gloss, key });
    atStart = word ? /[.!?:]/.test(trail) : atStart || /[.!?:]/.test(lead);
  }
  const mixed = shuffle(tiles, random);
  const correct = (order) => accepted(item).some((sentence) => sameWords(sentence, order.map((tile) => tile.word).join(' ')));
  // When the random order is a correct one, the first tiles move to the end until it is not.
  for (let turn = 0; turn < mixed.length; turn++) {
    const order = [...mixed.slice(turn), ...mixed.slice(0, turn)];
    if (!correct(order)) return order;
  }
  return mixed;
}

/**
 * The exercise for an entry { id, box, from, repair } of a session, as plain data:
 * { id, topic, context, step, type, en, showEnglish, repair, guess, item } and, by type,
 * - 'choose-form' (gap sentence, step 1): tokens with one empty `gap` token, and options;
 * - 'type-form' (gap sentence, step 2): the same tokens, and the cue;
 * - 'choose-sentence' (word-order sentence, step 1): options;
 * - 'tiles' (word-order sentence, step 2): tiles;
 * - 'type-sentence' (step 3): nothing more; the learner types the sentence from the English.
 * showEnglish: show `en` before the answer (step 3, or the setting "show English before
 * answering"). guess: "I guessed" has a meaning, because a correct answer moves the box.
 * item: the sentence of the content, for checkAnswer and feedback; the page shows nothing of
 * it before the answer. `random` gives the order of the options and of the tiles.
 */
export function buildExercise(content, entry, settings, random) {
  const { item, topic } = findSentence(content, entry.id);
  const step = stepOf(entry.box, topic, settings);
  const { answer } = parseGap(item.de);
  const base = {
    id: item.id, topic: topic.id, context: item.c, step, type: 'type-sentence', en: item.en,
    showEnglish: step === 3 || settings.englishFirst, repair: entry.repair === true, guess: !entry.repair && entry.from !== 'early', item,
  };
  if (step === 3) return base;
  if (answer === null) {
    if (step === 1) return { ...base, type: 'choose-sentence', options: shuffle([item.de, ...Object.keys(item.bad)], random) };
    return { ...base, type: 'tiles', tiles: tilesOf(content, item, random) };
  }
  const tokens = hideGap(sentenceTokens(content, item));
  if (step === 1) return { ...base, type: 'choose-form', tokens, options: shuffle([answer, ...Object.keys(item.opts)], random) };
  return { ...base, type: 'type-form', tokens, cue: item.cue };
}
