// What the page shows after an answer, as plain data. No DOM and no Node imports.
import { sentenceTokens } from './exercise.js';
import { parseGap } from './text.js';

/**
 * The feedback for an answered exercise. `outcome` comes from checkAnswer, or from
 * acceptAnswer after "My answer was also right".
 * - verdict: 'correct' or 'wrong'. slips: the slips of a correct answer, to show only.
 * - sentence: the correct sentence. tokens: its words with their glosses; `gap` marks the
 *   tested form. en: the translation. why: the reason.
 * - given: the learner's wrong form or sentence. wrongReason: why that wrong option is wrong.
 * - diff: the word-by-word difference of a typed sentence, with canAccept for "My answer
 *   was also right".
 * - retype: what the learner types once after a wrong typed answer: the form of the gap, or
 *   the whole sentence at step 3.
 * - canGuess: "I guessed" is offered. topic: the topic id, for "More about this rule".
 * A field that does not apply is null or false.
 */
export function feedback(content, exercise, outcome) {
  const { item, type } = exercise;
  const { text, answer } = parseGap(item.de);
  const wrong = outcome.verdict === 'wrong';
  const typed = type === 'type-form' || type === 'type-sentence';
  return {
    verdict: outcome.verdict,
    slips: outcome.slips,
    sentence: text,
    tokens: sentenceTokens(content, item),
    given: wrong ? outcome.given : null,
    en: item.en,
    why: item.why,
    wrongReason: wrong ? outcome.reason : null,
    diff: wrong ? outcome.diff : null,
    canAccept: wrong && outcome.diff !== null,
    retype: wrong && typed ? (type === 'type-form' ? answer : text) : null,
    canGuess: !wrong && !outcome.accepted && exercise.guess,
    topic: exercise.topic,
  };
}
