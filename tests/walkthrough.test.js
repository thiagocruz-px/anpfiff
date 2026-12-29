// A walk through the first days of a learner, with the 36 seed sentences of the real content
// and all modules together.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkAnswer, retypeOk } from '../site/js/answer.js';
import { loadContent } from '../site/js/content.js';
import { today } from '../site/js/days.js';
import { buildExercise } from '../site/js/exercise.js';
import { feedback } from '../site/js/feedback.js';
import { countLookup, frequentWords } from '../site/js/lookups.js';
import { changeSettings, loadProgress, saveProgress, startProgress } from '../site/js/progress.js';
import { buildSession, nextEntry, record, sessionCount, summary } from '../site/js/session.js';
import { doneToday, markDay } from '../site/js/streak.js';
import { parseGap, plainWords } from '../site/js/text.js';
import { memoryStore, seeded } from './fixture.js';

const order = (n) => `a1-verbzweit.${n}`;
const article = (n) => `a1-akkusativ.${n}`;
/** The places of a topic's first 18 sentences: its introduction set, then 4 more per context. */
const intro = (prefix) => ['daily.01', 'daily.02', 'fb.01', 'fb.02', 'it.01', 'it.02'].map(prefix);
const rest = (prefix) => ['daily', 'fb', 'it'].flatMap((c) => [3, 4, 5, 6].map((n) => prefix(`${c}.0${n}`)));

/**
 * The walk uses the two seed topics with their first 18 sentences each, picked by id. Every
 * other sentence and rule card of the real content is left out, so those topics count as not
 * written yet and the walk stays the same while the content grows.
 */
const seedTopics = ['a1-verbzweit', 'a1-akkusativ'];
const seedIds = new Set([order, article].flatMap((prefix) => [...intro(prefix), ...rest(prefix)]));
const content = await loadContent((file) => {
  const json = JSON.parse(readFileSync(new URL(`../site/content/${file}`, import.meta.url), 'utf8'));
  if (!file.startsWith('packs/')) return json;
  const cards = Object.fromEntries(Object.entries(json.cards).filter(([id]) => seedTopics.includes(id)));
  return { ...json, cards, items: json.items.filter((item) => seedIds.has(item.id)) };
});
const store = memoryStore();
const random = seeded(2027);
let now = new Date(2027, 0, 4, 19, 30);
const clock = () => now;

/** The correct answer to an exercise, as the learner gives it. */
function rightInput(exercise) {
  const { text, answer } = parseGap(exercise.item.de);
  if (exercise.type === 'choose-form' || exercise.type === 'type-form') return answer;
  if (exercise.type !== 'tiles') return text;
  const left = [...exercise.tiles];
  return plainWords(text).split(' ').map((word) => {
    const at = left.findIndex((tile) => tile.word.toLowerCase() === word);
    assert.notEqual(at, -1, `${exercise.id}: no tile for ${word}`);
    return left.splice(at, 1)[0].word;
  });
}

/** A wrong answer: the first wrong option, or the tiles as they lie. */
function wrongInput(exercise) {
  if (exercise.type === 'tiles') return exercise.tiles.map((tile) => tile.word);
  return Object.keys(exercise.item.opts ?? exercise.item.bad)[0];
}

/**
 * One day at the page: load the progress, build the session, answer every exercise through
 * the modules and save. `plan(n)` says how the learner answers exercise n of the day: 'right',
 * 'wrong' or 'guess'; a sentence that comes back is answered right. Before a gap sentence is
 * answered, the learner looks up its first word.
 */
function practise(plan) {
  const day = today(clock);
  let { progress, error } = loadProgress(store);
  assert.equal(error, null);
  assert.equal(doneToday(progress, day), false);
  let session = buildSession(content, progress, { today: day, random });
  const planned = sessionCount(session).left;
  const log = [];
  for (let entry = nextEntry(session); entry; entry = nextEntry(session)) {
    if (entry.card) {
      log.push({ card: entry.card });
      ({ progress, session } = record(content, progress, session, null, day));
      continue;
    }
    const exercise = buildExercise(content, entry, progress.settings, random);
    if (exercise.tokens) progress = countLookup(progress, exercise.tokens.find((token) => token.gloss));
    const how = entry.repair ? 'right' : plan(log.filter((line) => !line.card).length);
    const shown = feedback(content, exercise, checkAnswer(exercise, how === 'wrong' ? wrongInput(exercise) : rightInput(exercise)));
    assert.equal(shown.verdict, how === 'wrong' ? 'wrong' : 'correct', `${exercise.id} ${exercise.type}`);
    assert.equal(shown.sentence, parseGap(exercise.item.de).text);
    assert.ok(shown.tokens.every((token) => !token.word || /^\d/.test(token.word) || token.gloss), `${exercise.id}: after the answer every word has a gloss`);
    if (how === 'wrong') assert.ok(exercise.type === 'tiles' || shown.wrongReason, `${exercise.id}: a wrong option has its reason`);
    if (shown.retype) assert.equal(retypeOk(exercise, shown.retype), true);
    if (how === 'guess') assert.equal(shown.canGuess, true);
    ({ progress, session } = record(content, progress, session, how === 'guess' ? 'guessed' : shown.verdict, day));
    saveProgress(store, progress);
    log.push({ id: entry.id, from: entry.from, step: exercise.step, type: exercise.type, repair: exercise.repair, retype: shown.retype });
  }
  progress = markDay(progress, day);
  saveProgress(store, progress);
  return { day, log, planned, progress, summary: summary(content, progress, session, day) };
}

/** The lines of a log that came from one part of the session, as "id: type at step n", sorted. */
const lines = (log, from) => log.filter((line) => line.from === from && !line.repair).map((line) => `${line.id}: ${line.type} at step ${line.step}`).sort();

test('day 1, day 2 and day 4 of a learner with the seed sentences of the real content', () => {
  assert.deepEqual(content.topics.filter((t) => t.written).map((t) => [t.id, t.items.length]), seedTopics.map((id) => [id, 18]), 'the walk has the 36 seed sentences and nothing else');
  saveProgress(store, changeSettings(startProgress(), { examDate: '2027-03-13' }));

  // Day 1, a Monday: the first seed topic is new. One answer is wrong and one is a guess.
  const day1 = practise((n) => ['right', 'wrong', 'guess'][n] ?? 'right');
  assert.equal(day1.day, '2027-01-04');
  assert.deepEqual(day1.log[0], { card: 'a1-verbzweit' }, 'the walk starts with the rule card of the first seed topic');
  assert.deepEqual(lines(day1.log, 'new'), intro(order).map((id) => `${id}: choose-sentence at step 1`));
  assert.deepEqual(day1.log.map((line) => line.id ?? 'card'), ['card', ...['daily.01', 'daily.02', 'it.01', 'it.02', 'fb.01', 'fb.02', 'daily.02'].map(order)]);
  assert.equal(day1.log.at(-1).repair, true, 'the failed sentence came back after four other exercises');
  assert.deepEqual(day1.progress.boxes, {
    [order('daily.01')]: { box: 2, due: '2027-01-07' },
    [order('daily.02')]: { box: 1, due: '2027-01-05' },
    [order('it.01')]: { box: 1, due: '2027-01-05' },
    [order('it.02')]: { box: 2, due: '2027-01-07' },
    [order('fb.01')]: { box: 2, due: '2027-01-07' },
    [order('fb.02')]: { box: 2, due: '2027-01-07' },
  });
  assert.deepEqual(day1.progress.introduced, { 'a1-verbzweit': '2027-01-04' });
  assert.deepEqual(day1.summary, { done: 7, accuracy: 5 / 6, dueTomorrow: 2, streak: 1, daysToExam: 68 });
  assert.equal(doneToday(loadProgress(store).progress, today(clock)), true);

  // Day 2: the failed sentence and the guessed one are due at step 1. The second topic is new,
  // and the first topic gives fresh sentences at step 2.
  now = new Date(2027, 0, 5, 7, 15);
  const day2 = practise(() => 'right');
  assert.equal(day2.day, '2027-01-05');
  assert.deepEqual(lines(day2.log, 'review'), [order('daily.02'), order('it.01')].map((id) => `${id}: choose-sentence at step 1`));
  assert.deepEqual(day2.log.filter((line) => line.card), [{ card: 'a1-akkusativ' }]);
  assert.deepEqual(lines(day2.log, 'new'), intro(article).map((id) => `${id}: choose-form at step 1`));
  assert.deepEqual(lines(day2.log, 'fresh'), rest(order).map((id) => `${id}: tiles at step 2`));
  assert.deepEqual([day2.planned, day2.log.length], [20, 21], '2 reviews, 6 new and 12 fresh sentences, and a rule card');
  assert.deepEqual(day2.summary, { done: 20, accuracy: 1, dueTomorrow: 0, streak: 2, daysToExam: 67 });

  // Day 4, after a missed day: the four sentences that were right on day 1 are due at step 2.
  now = new Date(2027, 0, 7, 22, 45);
  const day4 = practise((n) => (n === 4 ? 'wrong' : 'right'));
  assert.equal(day4.day, '2027-01-07');
  assert.deepEqual(lines(day4.log, 'review'), ['daily.01', 'fb.01', 'fb.02', 'it.02'].map((n) => `${order(n)}: tiles at step 2`));
  assert.deepEqual(day4.log.filter((line) => line.card), [], 'no seed topic is left to start');
  assert.deepEqual(lines(day4.log, 'fresh'), rest(article).map((id) => `${id}: type-form at step 2`));
  const failed = day4.log[4];
  assert.deepEqual([failed.id, failed.type, failed.retype], [article('daily.03'), 'type-form', 'einen'], 'the correct form is typed once after a wrong typed answer');
  assert.deepEqual(day4.log[9], { ...failed, repair: true, retype: null }, 'and the same exercise comes back after four others');
  assert.deepEqual(day4.summary, { done: 17, accuracy: 15 / 16, dueTomorrow: 9, streak: 3, daysToExam: 65 });
  assert.deepEqual(day4.progress.streak, { count: 3, last: '2027-01-07', forgiven: '2027-01-06' }, 'one missed day a week is forgiven');

  // What the days have left behind.
  const { boxes, settings } = day4.progress;
  for (const n of ['daily.01', 'fb.01', 'fb.02', 'it.02']) {
    assert.deepEqual(boxes[order(n)], { box: 3, due: '2027-01-14' }, n);
    assert.equal(buildExercise(content, { id: order(n), box: 3, from: 'review' }, settings, random).type, 'type-sentence', 'next time at step 3');
  }
  assert.deepEqual(boxes[article('daily.03')], { box: 1, due: '2027-01-08' });
  assert.deepEqual(boxes[order('daily.02')], { box: 2, due: '2027-01-08' });
  assert.deepEqual([1, 2, 3].map((box) => Object.values(boxes).filter((entry) => entry.box === box).length), [1, 8, 27], 'all 36 sentences are in a box');
  assert.deepEqual(frequentWords(day4.progress).map((w) => [w.word, w.count, w.meaning]), [['ich', 7, 'I'], ['der', 4, 'the']], 'the first word of every gap exercise was looked up, also of the one that came back');
  assert.deepEqual(loadProgress(store), { progress: day4.progress, error: null });
});
