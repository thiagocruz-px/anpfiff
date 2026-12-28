import assert from 'node:assert/strict';
import test from 'node:test';
import { GAPS, gapOf, longestGap, review, stepOf } from '../site/js/schedule.js';

const day = '2027-01-04';

test('five boxes with gaps of 1, 3, 7, 14 and 30 days', () => {
  assert.deepEqual(GAPS, [1, 3, 7, 14, 30]);
  assert.deepEqual([1, 2, 3, 4, 5].map((box) => gapOf(box, day, null)), [1, 3, 7, 14, 30]);
});

test('correct moves a sentence up one box, and box 5 is the last', () => {
  assert.deepEqual(review(1, 'correct', day, null), { box: 2, due: '2027-01-07' });
  assert.deepEqual(review(2, 'correct', day, null), { box: 3, due: '2027-01-11' });
  assert.deepEqual(review(3, 'correct', day, null), { box: 4, due: '2027-01-18' });
  assert.deepEqual(review(4, 'correct', day, null), { box: 5, due: '2027-02-03' });
  assert.deepEqual(review(5, 'correct', day, null), { box: 5, due: '2027-02-03' });
});

test('wrong moves a sentence to box 1, due the next day', () => {
  for (const box of [1, 2, 3, 4, 5]) assert.deepEqual(review(box, 'wrong', day, null), { box: 1, due: '2027-01-05' }, `box ${box}`);
});

test('"I guessed" keeps a sentence in its box', () => {
  assert.deepEqual(review(1, 'guessed', day, null), { box: 1, due: '2027-01-05' });
  assert.deepEqual(review(2, 'guessed', day, null), { box: 2, due: '2027-01-07' });
  assert.deepEqual(review(4, 'guessed', day, null), { box: 4, due: '2027-01-18' });
});

test('the exam date caps the longest gap at the smaller of 30 days and 20% of the days left', () => {
  assert.equal(longestGap(day, '2027-07-03'), 30, '180 days left: 20% is 36, so 30');
  assert.equal(longestGap(day, '2027-04-14'), 20, '100 days left');
  assert.equal(longestGap(day, '2027-02-21'), 9, '48 days left: 9.6 is cut to 9');
  assert.equal(longestGap(day, '2027-01-07'), 1, '3 days left: never less than 1');
  assert.equal(longestGap(day, day), 30, 'on the exam day and after it there is no cap');
  assert.equal(longestGap(day, '2026-12-01'), 30);
  assert.equal(longestGap(day, null), 30);
  assert.deepEqual([1, 2, 3, 4, 5].map((box) => gapOf(box, day, '2027-02-21')), [1, 3, 7, 9, 9], 'no gap is longer than the cap');
  assert.deepEqual(review(4, 'correct', day, '2027-02-21'), { box: 5, due: '2027-01-13' });
  assert.deepEqual(review(2, 'correct', day, '2027-01-14'), { box: 3, due: '2027-01-06' }, '10 days left: every gap is at most 2');
});

test('box 1 is step 1, box 2 is step 2, boxes 3 to 5 are step 3', () => {
  const produce = { mode: 'produce' };
  assert.deepEqual([1, 2, 3, 4, 5].map((box) => stepOf(box, produce, { typeExtra: false })), [1, 2, 3, 3, 3]);
});

test('a "recognise" topic stops at step 2 unless typing for the A2 extra topics is on', () => {
  const recognise = { mode: 'recognise' };
  assert.deepEqual([1, 2, 3, 4, 5].map((box) => stepOf(box, recognise, { typeExtra: false })), [1, 2, 2, 2, 2]);
  assert.deepEqual([1, 2, 3, 4, 5].map((box) => stepOf(box, recognise, { typeExtra: true })), [1, 2, 3, 3, 3]);
  assert.equal(stepOf(5, { mode: 'produce' }, { typeExtra: true }), 3);
});
