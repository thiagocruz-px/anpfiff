// What an answer means. No DOM and no Node imports.
import { chunks, fillGap, parseGap, plainWords } from './text.js';

const FOLD = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ẞ: 'SS', '’': "'" };
/** A text with ae, oe, ue and ss in place of ä, ö, ü and ß, so that both ways to type a word are equal. */
const fold = (text) => text.replace(/[äöüßÄÖÜẞ’]/g, (c) => FOLD[c]);
/** A letter with a separate accent sign becomes one letter, as the content has it. */
const nfc = (text) => String(text).normalize('NFC');
/** The words of a text as one text to compare: no capitals, no punctuation, umlauts written out. */
const key = (text) => fold(plainWords(nfc(text)));

/** The sentences that are correct for a sentence of the content: its own text, then its `alt` list. */
export function accepted(item) {
  return [parseGap(item.de).text, ...(item.alt ?? [])];
}

/**
 * True when two texts have the same words in the same order. Capital letters and punctuation
 * do not count, and ae, oe, ue and ss count as ä, ö, ü and ß.
 */
export function sameWords(a, b) {
  return key(a) === key(b);
}

/** The words of a text, and for each comma the number of the word before it. */
function marks(text) {
  const words = [];
  const commas = new Set();
  for (const { lead, word, trail } of chunks(nfc(text))) {
    if (lead.includes(',')) commas.add(words.length - 1);
    if (word) words.push(word);
    if (trail.includes(',')) commas.add(words.length - 1);
  }
  return { words, commas };
}

/**
 * The slips of a typed text that has the words of the correct one: { type: 'capital', typed,
 * correct } for a wrong capital letter, { type: 'comma', after } for a missing comma after a word.
 */
function slipsOf(typed, correct) {
  const [a, b] = [marks(typed), marks(correct)];
  const capitals = b.words.flatMap((word, i) => (fold(word) === fold(a.words[i]) ? [] : [{ type: 'capital', typed: a.words[i], correct: word }]));
  const commas = [...b.commas].filter((i) => !a.commas.has(i)).map((i) => ({ type: 'comma', after: b.words[i] }));
  return [...capitals, ...commas];
}

/**
 * The word-by-word difference of a typed text from a correct one as a list of { op, word }:
 * 'same' for a word that is right, 'missing' for a word of the correct text that was not
 * typed, and 'extra' for a typed word that the correct text does not have there.
 */
export function wordDiff(typed, correct) {
  const [a, b] = [marks(typed).words, marks(correct).words];
  const same = (i, j) => fold(a[i]).toLowerCase() === fold(b[j]).toLowerCase();
  // common[i][j]: the most words that a from i and b from j have in common, in order.
  const common = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i][j] = same(i, j) ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const diff = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(i, j)) {
      diff.push({ op: 'same', word: b[j] });
      i += 1;
      j += 1;
    } else if (j === b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) {
      diff.push({ op: 'extra', word: a[i] });
      i += 1;
    } else {
      diff.push({ op: 'missing', word: b[j] });
      j += 1;
    }
  }
  return diff;
}

/** The reason of the wrong option or the wrong sentence that an answer is equal to, or null. */
function reasonFor(item, sentence) {
  const wrong = item.opts ? Object.entries(item.opts).map(([fill, reason]) => [fillGap(item.de, fill), reason]) : Object.entries(item.bad);
  return wrong.find(([text]) => sameWords(text, sentence))?.[1] ?? null;
}

/**
 * Check the answer to an exercise. `input` is the chosen option, the typed text, or the words
 * of the tiles in the learner's order. Returns { verdict, given, slips, reason, diff, accepted }:
 * - verdict: 'correct' or 'wrong'. A typed answer or a tile order is correct when it has the
 *   words of the sentence or of one of its `alt` sentences (sameWords).
 * - given: the answer as text. slips: the slips of a correct typed answer.
 * - reason: why the wrong option is wrong that the answer is equal to, or null.
 * - diff: for a typed sentence that differs, its wordDiff from the nearest correct sentence.
 */
export function checkAnswer(exercise, input) {
  const { item, type } = exercise;
  const given = Array.isArray(input) ? input.join(' ') : String(input ?? '').trim().split(/\s+/).join(' ');
  const outcome = { verdict: 'wrong', given, slips: [], reason: null, diff: null, accepted: false };
  const { text, answer } = parseGap(item.de);
  if (type === 'choose-form' || type === 'choose-sentence') {
    // An option is right or wrong as it is written: daß as an option is not dass.
    const wrong = type === 'choose-form' ? item.opts : item.bad;
    if (given === (type === 'choose-form' ? answer : text)) return { ...outcome, verdict: 'correct' };
    return { ...outcome, reason: Object.hasOwn(wrong, given) ? wrong[given] : null };
  }
  const sentence = type === 'type-form' ? fillGap(item.de, given) : given;
  const match = accepted(item).find((correct) => sameWords(correct, sentence));
  if (match !== undefined) return { ...outcome, verdict: 'correct', slips: type === 'tiles' ? [] : slipsOf(sentence, match) };
  const reason = reasonFor(item, sentence);
  if (type !== 'type-sentence') return { ...outcome, reason };
  const changes = (diff) => diff.filter((part) => part.op !== 'same').length;
  const diffs = accepted(item).map((correct) => wordDiff(given, correct));
  return { ...outcome, reason, diff: diffs.reduce((best, diff) => (changes(diff) < changes(best) ? diff : best)) };
}

/**
 * "My answer was also right": the outcome of a typed sentence that differs, turned into a
 * correct answer. Any other outcome is returned as it is.
 */
export function acceptAnswer(outcome) {
  return outcome.verdict === 'wrong' && outcome.diff ? { ...outcome, verdict: 'correct', accepted: true } : outcome;
}

/** True when the learner has typed the correct form after a wrong typed answer. It is checked as an answer is. */
export function retypeOk(exercise, typed) {
  return checkAnswer(exercise, typed).verdict === 'correct';
}
