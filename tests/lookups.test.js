import assert from 'node:assert/strict';
import test from 'node:test';
import { buildExercise, sentenceTokens } from '../site/js/exercise.js';
import { countLookup, frequentWords } from '../site/js/lookups.js';
import { startProgress } from '../site/js/progress.js';
import { content, ids, put, seeded } from './fixture.js';

const start = startProgress();
const [heute, spielt, anna, number] = sentenceTokens(content, content.topics[2].items[0]);
const times = (progress, token, n) => Array.from({ length: n }).reduce((p) => countLookup(p, token), progress);

test('each look-up before the answer is counted per word, with the gloss that was shown', () => {
  const progress = times(times(start, heute, 2), spielt, 1);
  assert.deepEqual(progress.lookups, { heute: { n: 2, meaning: 'today', note: '' }, spielt: { n: 1, meaning: 'plays', note: 'er/sie/es-form of spielen' } });
  assert.deepEqual(start.lookups, {}, 'the progress before is not changed');
  assert.equal(countLookup(progress, number), progress, 'a number has no gloss and is not counted');
  const blank = buildExercise(content, { id: ids('a1-gap')[0], box: 1, from: 'new' }, start.settings, seeded()).tokens[2];
  assert.equal(countLookup(progress, blank), progress, 'the gap has no card');
});

test('Heute at the start of a sentence and heute on a tile are one word', () => {
  const { tiles } = buildExercise(content, { id: ids('a1-order')[0], box: 2, from: 'review' }, start.settings, seeded());
  const progress = countLookup(countLookup(start, heute), tiles.find((t) => t.word === 'heute'));
  assert.deepEqual(progress.lookups, { heute: { n: 2, meaning: 'today', note: '' } });
});

test('the word list has the words looked up three or more times, the most looked-up first', () => {
  const progress = times(times(times(start, spielt, 3), anna, 2), heute, 5);
  assert.deepEqual(frequentWords(progress), [{ word: 'heute', count: 5, meaning: 'today', note: '' }, { word: 'spielt', count: 3, meaning: 'plays', note: 'er/sie/es-form of spielen' }]);
  assert.deepEqual(frequentWords(times(progress, anna, 1)).map((w) => w.word), ['heute', 'Anna', 'spielt'], 'the same count: in the order of the alphabet');
  assert.deepEqual(frequentWords(progress, 6), []);
});

test('a word with the name of an object method is counted like any other', () => {
  const token = { word: 'constructor', gloss: { meaning: 'builder', note: '' }, key: 'constructor' };
  assert.deepEqual(times(start, token, 3).lookups, { constructor: { n: 3, meaning: 'builder', note: '' } });
});

test('look-ups never change the review schedule', () => {
  const before = put(start, ids('a1-gap').slice(0, 3), 2, '2027-01-07');
  const after = times(before, heute, 4);
  assert.deepEqual({ ...after, lookups: {} }, before);
});
