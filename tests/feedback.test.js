import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptAnswer, checkAnswer } from '../site/js/answer.js';
import { buildExercise } from '../site/js/exercise.js';
import { feedback } from '../site/js/feedback.js';
import { startProgress } from '../site/js/progress.js';
import { content, ids, seeded } from './fixture.js';

const { settings } = startProgress();
const [gap, order] = [ids('a1-gap'), ids('a1-order')];
const exercise = (id, box, entry = {}) => buildExercise(content, { id, box, from: 'review', ...entry }, settings, seeded());
/** The feedback for an answer to a sentence in a box. */
const answer = (id, box, input, entry) => {
  const built = exercise(id, box, entry);
  return feedback(content, built, checkAnswer(built, input));
};
const why = 'Eight words are the least that why needs.';

test('after a correct choice: the verdict, the sentence with the tested form marked, the translation and the reason', () => {
  const data = answer(gap[0], 1, 'den');
  assert.deepEqual(Object.keys(data), ['verdict', 'slips', 'sentence', 'tokens', 'given', 'en', 'why', 'wrongReason', 'diff', 'canAccept', 'retype', 'canGuess', 'topic']);
  const { tokens, ...rest } = data;
  assert.deepEqual(rest, {
    verdict: 'correct', slips: [], sentence: 'Ich sehe den Ball 1.', given: null, en: 'I see ball 1.', why,
    wrongReason: null, diff: null, canAccept: false, retype: null, canGuess: true, topic: 'a1-gap',
  });
  assert.deepEqual(tokens.map((t) => [t.word, t.gap, t.gloss?.meaning ?? null]), [['Ich', false, 'I'], ['sehe', false, 'see'], ['den', true, 'the'], ['Ball', false, 'ball'], ['1', false, null]]);
});

test('after a wrong choice: the wrong form and the reason why that option is wrong', () => {
  const form = answer(gap[0], 1, 'dem');
  assert.deepEqual([form.verdict, form.given, form.wrongReason, form.why], ['wrong', 'dem', 'Dative; sehen takes the accusative.', why]);
  assert.deepEqual([form.retype, form.canGuess, form.canAccept, form.diff], [null, false, false, null], 'a choice is not typed again');
  const sentence = answer(order[0], 1, 'Heute Anna spielt 1.');
  assert.deepEqual([sentence.verdict, sentence.given, sentence.wrongReason, sentence.sentence], ['wrong', 'Heute Anna spielt 1.', 'The verb must be second.', 'Heute spielt Anna 1.']);
  assert.equal(sentence.tokens.some((t) => t.gap), false, 'a word-order sentence has no single tested form');
  const tiles = answer(order[0], 2, ['heute', 'Anna', 'spielt', '1']);
  assert.deepEqual([tiles.verdict, tiles.given, tiles.wrongReason, tiles.retype], ['wrong', 'heute Anna spielt 1', 'The verb must be second.', null]);
});

test('after a wrong typed answer the correct form is typed once', () => {
  const form = answer(gap[0], 2, 'der');
  assert.deepEqual([form.verdict, form.given, form.retype, form.wrongReason], ['wrong', 'der', 'den', 'Nominative; the ball is the object.']);
  assert.deepEqual([form.diff, form.canAccept], [null, false]);
  const sentence = answer(gap[0], 3, 'Ich sehe der Ball');
  assert.deepEqual([sentence.verdict, sentence.given, sentence.retype], ['wrong', 'Ich sehe der Ball', 'Ich sehe den Ball 1.']);
  assert.deepEqual(sentence.diff.filter((part) => part.op !== 'same'), [{ op: 'extra', word: 'der' }, { op: 'missing', word: 'den' }, { op: 'missing', word: '1' }]);
  assert.equal(sentence.canAccept, true, '"My answer was also right" is offered with the difference');
  assert.equal(answer(gap[0], 2, 'Den').retype, null, 'a slip is not typed again');
});

test('slips are shown with a correct verdict', () => {
  const data = answer(gap[0], 3, 'ich sehe den Ball 1');
  assert.deepEqual([data.verdict, data.slips, data.given, data.retype], ['correct', [{ type: 'capital', typed: 'ich', correct: 'Ich' }], null, null]);
});

test('"My answer was also right" gives the feedback of a correct answer', () => {
  const built = exercise(order[0], 3);
  const data = feedback(content, built, acceptAnswer(checkAnswer(built, 'Anna spielt 1 heute.')));
  assert.deepEqual([data.verdict, data.given, data.diff, data.retype, data.canAccept], ['correct', null, null, null, false]);
  assert.equal(data.canGuess, false, 'the learner has just said that the answer was right');
});

test('"I guessed" is offered after a correct answer that moves the box', () => {
  assert.equal(answer(order[0], 2, ['Anna', 'spielt', 'heute', '1']).canGuess, true);
  assert.equal(answer(gap[0], 2, 'den', { repair: true }).canGuess, false, 'a sentence that came back stays in box 1');
  assert.equal(answer(gap[0], 2, 'den', { from: 'early' }).canGuess, false, 'extra practice moves no box up');
});
