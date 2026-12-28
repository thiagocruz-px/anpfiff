import assert from 'node:assert/strict';
import test from 'node:test';
import { startProgress } from '../site/js/progress.js';
import { doneToday, markDay, streakOn } from '../site/js/streak.js';

const jan = (d) => `2027-01-${String(d).padStart(2, '0')}`;
/** The progress after finished sessions on these days of January 2027. */
const after = (...days) => days.reduce((progress, d) => markDay(progress, jan(d)), startProgress());

test('each new day with a finished session adds one to the streak', () => {
  assert.deepEqual(startProgress().streak, { count: 0, last: null, forgiven: null });
  assert.deepEqual(after(4).streak, { count: 1, last: jan(4), forgiven: null });
  assert.deepEqual(after(4, 5, 6).streak, { count: 3, last: jan(6), forgiven: null });
  assert.deepEqual(after(4, 5, 5, 5).streak, { count: 2, last: jan(5), forgiven: null }, 'more sessions on one day count once');
  assert.deepEqual(after(5, 4).streak, { count: 1, last: jan(5), forgiven: null }, 'a clock that goes back changes nothing');
});

test('one missed day a week does not break the streak', () => {
  assert.deepEqual(after(4, 5, 7).streak, { count: 3, last: jan(7), forgiven: jan(6) });
  assert.deepEqual(after(4, 5, 7, 8, 9, 10, 11, 12, 14).streak, { count: 9, last: jan(14), forgiven: jan(13) }, 'the next missed day is 7 days later');
});

test('a second missed day in the same week, or two days in a row, starts the streak again', () => {
  assert.deepEqual(after(4, 5, 7, 8, 10).streak, { count: 1, last: jan(10), forgiven: jan(6) });
  assert.deepEqual(after(4, 5, 7, 8, 9, 10, 11, 13).streak, { count: 1, last: jan(13), forgiven: jan(6) }, 'the 12th is only 6 days after the 6th');
  assert.deepEqual(after(4, 5, 8).streak, { count: 1, last: jan(8), forgiven: null });
});

test('streakOn shows the streak while today can still continue it, and 0 when it is broken', () => {
  const progress = after(4, 5, 6);
  assert.deepEqual([6, 7, 8, 9].map((d) => streakOn(progress, jan(d))), [3, 3, 3, 0]);
  const forgivenOnce = after(4, 5, 7);
  assert.deepEqual([7, 8, 9, 10].map((d) => streakOn(forgivenOnce, jan(d))), [3, 3, 0, 0], 'the missed day of this week is used up');
  assert.equal(streakOn(startProgress(), jan(4)), 0);
});

test('doneToday says whether a session was finished today', () => {
  assert.deepEqual([doneToday(after(4), jan(4)), doneToday(after(4), jan(5)), doneToday(startProgress(), jan(4))], [true, false, false]);
});
