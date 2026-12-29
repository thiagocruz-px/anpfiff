import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays } from '../site/js/days.js';
import { changeSettings, startProgress } from '../site/js/progress.js';
import { buildMoreRound, buildSession, buildTopicRound, finishSession, isKnown, nextEntry, record, restoreSessions, sessionCount, summary, topicState } from '../site/js/session.js';
import { markDay } from '../site/js/streak.js';
import { content, ids, known, put, seeded } from './fixture.js';

const day = '2027-01-04';
const later = '2027-01-20';
const start = startProgress();
const [gap, order, extra] = [ids('a1-gap'), ids('a1-order'), ids('a2x-extra')];
const cards = (session) => session.queue.filter((e) => e.card).map((e) => e.card);
const from = (session, kind) => session.queue.filter((e) => e.from === kind).map((e) => e.id);
const exercises = (session) => session.queue.filter((e) => !e.card).length;
const entries = (list, box, kind) => list.map((id) => ({ id, box, from: kind }));
const topic = (id) => content.topics.find((t) => t.id === id);

/** 24 due reviews: a1-order's introduction is the most overdue, then the rest of a1-gap, then a1-gap's introduction. */
function manyDue() {
  const progress = put(known(start, 'a1-gap', '2027-01-01', 2, day), gap.slice(6), 3, addDays(day, -1));
  return known(progress, 'a1-order', '2027-01-02', 1, addDays(day, -2));
}

/** Run a session: `step(result)` closes the next entry and returns it. */
function runner(progress, session, today = day) {
  const state = { progress, session };
  state.step = (result) => {
    const entry = nextEntry(state.session);
    Object.assign(state, record(content, state.progress, state.session, result, today));
    return entry;
  };
  return state;
}

test('day 1: the rule card and the first 6 sentences of the first written topic, in box 1', () => {
  const session = buildSession(content, start, { today: day });
  assert.deepEqual(session, { kind: 'daily', queue: [{ card: 'a1-gap' }, ...entries(gap.slice(0, 6), 1, 'new')], done: 0, first: 0, right: 0 });
  assert.equal(content.topics[0].written, false, 'a1-soon comes first in learning order, but it is not written yet');
  assert.deepEqual(sessionCount(session), { done: 0, left: 6 });
});

test('due reviews come first, the most overdue first, at most 20; with more than 20 no new topic starts', () => {
  const session = buildSession(content, manyDue(), { today: day });
  assert.deepEqual(session.queue.slice(0, 20), [...entries(order.slice(0, 6), 1, 'review'), ...entries(gap.slice(6), 3, 'review'), ...entries(gap.slice(0, 2), 2, 'review')]);
  assert.deepEqual(cards(session), [], 'a2x-extra is written and new, but 24 reviews are due');
  assert.deepEqual(from(session, 'fresh'), order.slice(6, 10), 'fresh sentences fill the session up to its size');
  assert.equal(exercises(session), 24);
});

test('with 20 due reviews the new topic starts, and its introduction is not cut', () => {
  const session = buildSession(content, put(manyDue(), order.slice(0, 4), 1, later), { today: day });
  assert.deepEqual(session.queue.slice(0, 20).map((e) => e.from), new Array(20).fill('review'));
  assert.deepEqual(session.queue.slice(20), [{ card: 'a2x-extra' }, ...entries(extra.slice(0, 6), 1, 'new')]);
  assert.equal(exercises(session), 26);
});

test('a session that is built again on a day with more than 20 due reviews starts no new topic either', () => {
  const progress = put(manyDue(), order.slice(0, 2), 1, later);
  const run = runner(progress, buildSession(content, progress, { today: day }));
  assert.equal(run.step('wrong').from, 'review');
  for (let n = 0; n < 4; n++) run.step('correct');
  assert.equal(run.step('correct').repair, true);
  assert.deepEqual(run.progress.reviewed, { day, count: 5 }, 'the sentence that came back is not counted twice');
  const again = buildSession(content, run.progress, { today: day });
  assert.deepEqual([from(again, 'review').length, cards(again)], [17, []], '17 reviews are left, but 22 were due today');
  const tomorrow = addDays(day, 1);
  const next = runner(run.progress, buildSession(content, run.progress, { today: tomorrow }), tomorrow);
  assert.deepEqual([from(next.session, 'review').length, cards(next.session)], [18, ['a2x-extra']], 'the next day counts from 0');
  next.step('correct');
  assert.deepEqual(next.progress.reviewed, { day: tomorrow, count: 1 });
});

test('a small session takes fewer reviews, and no new topic while reviews are left over', () => {
  const small = changeSettings(put(manyDue(), order.slice(0, 4), 1, later), { sessionSize: 10 });
  const session = buildSession(content, small, { today: day });
  assert.deepEqual(session.queue, [...entries(order.slice(4, 6), 1, 'review'), ...entries(gap.slice(6, 14), 3, 'review')]);
});

test('"new topics per day" limits the new topics of a day, and 0 gives none', () => {
  const before = known(start, 'a1-gap', '2027-01-01', 2, later);
  const one = buildSession(content, before, { today: day });
  assert.deepEqual(one.queue, [{ card: 'a1-order' }, ...entries(order.slice(0, 6), 1, 'new'), ...entries(gap.slice(6), 2, 'fresh')]);
  const none = buildSession(content, changeSettings(before, { newTopicsPerDay: 0 }), { today: day });
  assert.deepEqual(none.queue, entries(gap.slice(6), 2, 'fresh'));

  const today = known(start, 'a1-gap', day, 2, later);
  assert.deepEqual(cards(buildSession(content, today, { today: day })), [], 'a1-gap was introduced today');
  assert.deepEqual(cards(buildSession(content, today, { today: addDays(day, 1) })), ['a1-order']);
  assert.deepEqual(cards(buildSession(content, changeSettings(today, { newTopicsPerDay: 2 }), { today: day })), ['a1-order']);
  assert.deepEqual(cards(buildSession(content, changeSettings(start, { newTopicsPerDay: 3 }), { today: day })), ['a1-gap', 'a1-order', 'a2x-extra']);
});

test('fresh sentences of known topics start in box 2, the weakest topic first, until the session is full', () => {
  // a1-order comes later in learning order, but its sentences are in lower boxes.
  const strongGap = known(known(start, 'a1-gap', '2027-01-01', 3, later), 'a1-order', '2027-01-02', 1, later);
  const session = buildSession(content, strongGap, { today: day });
  assert.deepEqual(session.queue.slice(0, 7), [{ card: 'a2x-extra' }, ...entries(extra.slice(0, 6), 1, 'new')]);
  assert.deepEqual(session.queue.slice(7), [...entries(order.slice(6), 2, 'fresh'), ...entries(gap.slice(6, 12), 2, 'fresh')]);
  assert.equal(exercises(session), 24);
});

test('a context that is switched off is left out of reviews, new sentences and fresh sentences', () => {
  const noFootball = changeSettings(put(known(start, 'a1-gap', '2027-01-01', 2, day), gap.slice(6, 14), 2, day), { contexts: { fb: false } });
  const session = buildSession(content, noFootball, { today: day });
  const inFootball = (id) => id.includes('.fb.');
  assert.deepEqual(from(session, 'review'), gap.slice(0, 14).filter((id) => !inFootball(id)));
  assert.deepEqual(from(session, 'new'), order.slice(0, 4));
  assert.deepEqual(from(session, 'fresh'), [], 'the only unseen sentences of a1-gap are football');
  assert.deepEqual(from(buildSession(content, changeSettings(noFootball, { contexts: { fb: true } }), { today: day }), 'fresh'), gap.slice(14));
  const onlyIt = changeSettings(start, { contexts: { daily: false, fb: false } });
  assert.deepEqual(buildSession(content, onlyIt, { today: day }).queue, [{ card: 'a1-gap' }, ...entries(gap.slice(2, 4), 1, 'new')]);
});

test('with `random` the reviews are mixed; the rest keeps its order', () => {
  const progress = put(manyDue(), order.slice(0, 4), 1, later);
  const plain = buildSession(content, progress, { today: day });
  const mixed = buildSession(content, progress, { today: day, random: seeded(7) });
  assert.notDeepEqual(from(mixed, 'review'), from(plain, 'review'));
  assert.deepEqual(from(mixed, 'review').sort(), from(plain, 'review').sort());
  assert.deepEqual(mixed.queue.slice(20), plain.queue.slice(20));
});

test('an answer moves the sentence: correct up one box, wrong to box 1, "I guessed" stays', () => {
  const run = runner(start, buildSession(content, start, { today: day }));
  assert.deepEqual(run.step(), { card: 'a1-gap' });
  assert.deepEqual([run.session.done, run.progress], [0, start], 'a rule card is no exercise');
  run.step('correct');
  run.step('wrong');
  run.step('guessed');
  assert.deepEqual(run.progress.boxes, { [gap[0]]: { box: 2, due: addDays(day, 3) }, [gap[1]]: { box: 1, due: addDays(day, 1) }, [gap[2]]: { box: 1, due: addDays(day, 1) } });
  assert.deepEqual([run.session.done, run.session.first, run.session.right], [3, 3, 2]);
  assert.throws(() => run.step('right'), /the result must be one of correct, wrong, guessed/);

  const reviews = changeSettings(put(known(start, 'a1-gap', '2027-01-01', 2, day), [gap[0]], 5, day), { newTopicsPerDay: 0, examDate: addDays(day, 50) });
  const second = runner(reviews, buildSession(content, reviews, { today: day }));
  assert.deepEqual(second.step('correct'), { id: gap[1], box: 2, from: 'review' });
  second.step('guessed');
  assert.deepEqual([second.progress.boxes[gap[1]], second.progress.boxes[gap[2]]], [{ box: 3, due: addDays(day, 7) }, { box: 2, due: addDays(day, 3) }]);
  for (let n = 0; n < 3; n++) second.step('correct');
  assert.deepEqual(second.step('correct'), { id: gap[0], box: 5, from: 'review' });
  assert.deepEqual(second.progress.boxes[gap[0]], { box: 5, due: addDays(day, 10) }, 'the exam in 50 days caps the gap at 10');
  assert.deepEqual(second.step('correct'), { id: gap[6], box: 2, from: 'fresh' });
  assert.deepEqual(second.progress.boxes[gap[6]], { box: 3, due: addDays(day, 7) }, 'a fresh sentence starts from box 2');
});

test('a failed sentence comes back after four other exercises until it is right once, and is due the next day', () => {
  const progress = changeSettings(known(start, 'a1-gap', '2027-01-01', 2, day), { newTopicsPerDay: 0, sessionSize: 6 });
  const run = runner(progress, buildSession(content, progress, { today: day }));
  const failed = { box: 1, due: addDays(day, 1) };
  run.step('wrong');
  assert.deepEqual(run.session.queue, [...entries(gap.slice(1, 5), 2, 'review'), { id: gap[0], box: 2, from: 'review', repair: true }, ...entries([gap[5]], 2, 'review')]);
  assert.deepEqual(run.progress.boxes[gap[0]], failed);
  for (let n = 0; n < 4; n++) run.step('correct');
  assert.equal(run.step('wrong').repair, true, 'the same exercise has come back');
  assert.deepEqual(run.session.queue.map((e) => e.id), [gap[5], gap[0]], 'with fewer than four others left it comes last');
  run.step('correct');
  assert.equal(run.step('correct').repair, true);
  assert.equal(nextEntry(run.session), null);
  assert.deepEqual(run.progress.boxes[gap[0]], failed, 'the repair moves no box: the sentence is due the next day');
  assert.deepEqual([run.session.done, run.session.first, run.session.right], [8, 6, 5]);
  assert.deepEqual(record(content, run.progress, run.session, 'correct', day), { progress: run.progress, session: run.session });
  assert.deepEqual(from(buildSession(content, run.progress, { today: addDays(day, 1) }), 'review'), [gap[0]]);
});

test('a rule card is not one of the four other exercises', () => {
  const two = changeSettings(start, { newTopicsPerDay: 2 });
  const run = runner(two, buildSession(content, two, { today: day }));
  run.step();
  run.step('correct');
  run.step('correct');
  run.step('wrong');
  assert.deepEqual(run.session.queue.slice(0, 7), [...entries(gap.slice(3, 6), 1, 'new'), { card: 'a1-order' }, ...entries([order[0]], 1, 'new'), { id: gap[2], box: 1, from: 'new', repair: true }, ...entries([order[1]], 1, 'new')]);
});

test('a topic is introduced when the last sentence of its introduction set is answered', () => {
  const run = runner(start, buildSession(content, start, { today: day }));
  run.step();
  for (let n = 0; n < 5; n++) run.step('correct');
  assert.deepEqual(run.progress.introduced, {});
  assert.equal(isKnown(topic('a1-gap'), run.progress), false);
  assert.deepEqual(buildSession(content, run.progress, { today: day }).queue, [{ card: 'a1-gap' }, ...entries([gap[5]], 1, 'new')], 'a session that is built again goes on with the introduction');
  run.step('wrong');
  assert.deepEqual(run.progress.introduced, { 'a1-gap': day });
  assert.equal(isKnown(topic('a1-gap'), run.progress), true);
  assert.deepEqual(buildSession(content, run.progress, { today: day }).queue, entries(gap.slice(6), 2, 'fresh'), 'no second new topic today');
  const next = buildSession(content, run.progress, { today: addDays(day, 1) });
  assert.deepEqual(next.queue.slice(0, 2), [{ id: gap[5], box: 1, from: 'review' }, { card: 'a1-order' }]);

  const fourSeen = put(start, gap.slice(0, 4), 2, later);
  assert.equal(isKnown(topic('a1-gap'), fourSeen), false);
  assert.equal(isKnown(topic('a1-gap'), changeSettings(fourSeen, { contexts: { fb: false } })), true, 'nothing of the introduction is left in the contexts that are on');
  assert.equal(isKnown(topic('a1-soon'), start), false);
});

test('a round for one topic, with an optional context', () => {
  const all = buildTopicRound(content, start, 'a1-order', { today: day });
  assert.deepEqual(all, { kind: 'topic', queue: [{ card: 'a1-order' }, ...entries(order.slice(0, 6), 1, 'new'), ...entries(order.slice(6), 2, 'fresh')], done: 0, first: 0, right: 0 });
  const it = buildTopicRound(content, start, 'a1-order', { today: day, context: 'it' });
  assert.deepEqual(it.queue, [{ card: 'a1-order' }, ...entries(order.slice(2, 4), 1, 'new'), ...entries(order.slice(10, 14), 2, 'fresh')]);

  const progress = put(known(start, 'a1-order', '2027-01-01', 2, later), [order[1]], 3, day);
  const round = buildTopicRound(content, progress, 'a1-order', { today: day });
  assert.deepEqual(round.queue, [...entries([order[1]], 3, 'review'), ...entries(order.slice(6), 2, 'fresh'), ...entries([order[0], ...order.slice(2, 6)], 2, 'early')]);
  const noFootball = changeSettings(progress, { contexts: { fb: false } });
  assert.ok(buildTopicRound(content, noFootball, 'a1-order', { today: day }).queue.every((e) => !e.id.includes('.fb.')));
  assert.deepEqual(from(buildTopicRound(content, noFootball, 'a1-order', { today: day, context: 'fb' }), 'fresh'), order.slice(14), 'the chosen context counts, also when it is off in the settings');
  assert.equal(exercises(buildTopicRound(content, changeSettings(progress, { sessionSize: 8 }), 'a1-order', { today: day })), 8);

  for (const id of ['a1-soon', 'no-topic']) assert.deepEqual(buildTopicRound(content, start, id, { today: day }).queue, [], id);
});

test('"Practise more": due reviews, then fresh sentences, then sentences that are not due; no new topic', () => {
  const progress = put(known(start, 'a1-gap', day, 2, addDays(day, 3)), [gap[0]], 1, addDays(day, 1));
  const more = buildMoreRound(content, progress, { today: day });
  assert.deepEqual(more, { kind: 'more', queue: [...entries(gap.slice(6), 2, 'fresh'), ...entries([gap[0]], 1, 'early'), ...entries(gap.slice(1, 6), 2, 'early')], done: 0, first: 0, right: 0 });
  const withDue = buildMoreRound(content, put(progress, [gap[3]], 4, day), { today: day });
  assert.deepEqual(withDue.queue[0], { id: gap[3], box: 4, from: 'review' });
  assert.equal(exercises(buildMoreRound(content, manyDue(), { today: day })), 24);
  assert.deepEqual(buildMoreRound(content, start, { today: day }).queue, []);
});

test('extra practice of a sentence that is not due moves it only when the answer is wrong', () => {
  const progress = put(known(start, 'a1-gap', '2027-01-01', 2, later), gap.slice(6), 4, later);
  const run = runner(progress, buildMoreRound(content, progress, { today: day }));
  assert.deepEqual(run.step('correct'), { id: gap[0], box: 2, from: 'early' });
  assert.deepEqual(run.progress, progress);
  run.step('wrong');
  assert.deepEqual(run.progress.boxes[gap[1]], { box: 1, due: addDays(day, 1) });
  assert.deepEqual(run.session.queue[4], { id: gap[1], box: 2, from: 'early', repair: true });
});

test('the summary of a session: exercises done, accuracy, reviews due tomorrow, streak, days to the exam', () => {
  const progress = changeSettings(known(start, 'a1-gap', '2027-01-01', 2, day), { newTopicsPerDay: 0, sessionSize: 6, examDate: '2027-03-01' });
  const run = runner(progress, buildSession(content, progress, { today: day }));
  assert.deepEqual(summary(content, progress, run.session, day), { done: 0, accuracy: null, dueTomorrow: 6, streak: 0, daysToExam: 56 });
  run.step('wrong');
  while (nextEntry(run.session)) run.step('correct');
  const done = markDay(run.progress, day);
  assert.deepEqual(summary(content, done, run.session, day), { done: 7, accuracy: 5 / 6, dueTomorrow: 1, streak: 1, daysToExam: 56 });
  assert.equal(summary(content, changeSettings(done, { contexts: { daily: false } }), run.session, day).dueTomorrow, 0, 'the failed sentence is from daily life');
  assert.equal(summary(content, changeSettings(done, { examDate: day }), run.session, day).daysToExam, 0);
  for (const examDate of [null, '2026-12-31']) assert.equal(summary(content, changeSettings(done, { examDate }), run.session, day).daysToExam, null);
});

test('topicState gives the state of a topic and its sentences per box', () => {
  assert.deepEqual(topicState(topic('a1-soon'), start, day), { state: 'soon', seen: 0, due: 0, boxes: [0, 0, 0, 0, 0] });
  assert.deepEqual(topicState(topic('a1-gap'), start, day), { state: 'new', seen: 0, due: 0, boxes: [0, 0, 0, 0, 0] });
  const progress = put(put(known(start, 'a1-gap', '2027-01-01', 2, later), gap.slice(6, 9), 5, later), [gap[0]], 1, day);
  assert.deepEqual(topicState(topic('a1-gap'), progress, day), { state: 'known', seen: 9, due: 1, boxes: [1, 5, 0, 0, 3] });
});

test('a finished daily session or "Practise more" round counts for the streak; a topic round or an empty session does not', () => {
  const session = (kind, done) => ({ kind, queue: [], done, first: done, right: done });
  for (const kind of ['daily', 'more']) assert.deepEqual(finishSession(start, session(kind, 3), day), markDay(start, day), kind);
  assert.equal(finishSession(start, session('topic', 3), day), start, 'the daily session is still offered after a round for one topic');
  assert.equal(finishSession(start, session('daily', 0), day), start, 'a day with nothing to practise is not a finished session');
});

test('saved sessions are restored on the same day, also in the middle and when finished', () => {
  const run = runner(start, buildSession(content, start, { today: day }));
  run.step();
  run.step('wrong');
  const round = buildTopicRound(content, run.progress, 'a1-order', { today: day, context: 'fb' });
  const saved = JSON.parse(JSON.stringify({ day, daily: run.session, round }));
  assert.deepEqual(restoreSessions(saved, content, day), { day, daily: run.session, round });
  assert.equal(run.session.queue[4].repair, true, 'the failed sentence that comes back is kept');
  const done = { kind: 'daily', queue: [], done: 7, first: 6, right: 5 };
  assert.deepEqual(restoreSessions({ day, daily: done, round: null }, content, day), { day, daily: done, round: null });
  assert.deepEqual(restoreSessions(saved, content, addDays(day, 1)), { day: addDays(day, 1), daily: null, round: null }, 'a session of another day is dropped');
});

test('a saved value that is not a session of this content is dropped', () => {
  const none = { day, daily: null, round: null };
  for (const saved of [null, undefined, 'text', 7, [], {}, { day }]) assert.deepEqual(restoreSessions(saved, content, day), none, JSON.stringify(saved));
  const good = { kind: 'daily', queue: [{ card: 'a1-gap' }, { id: gap[0], box: 1, from: 'new' }], done: 0, first: 0, right: 0 };
  const daily = (change) => restoreSessions({ day, daily: change(structuredClone(good)) }, content, day).daily;
  assert.deepEqual(daily((s) => s), good);
  assert.deepEqual(daily((s) => ({ ...s, queue: [{ ...s.queue[1], repair: true, more: '<b>' }], extra: 1 })), { ...good, queue: [{ id: gap[0], box: 1, from: 'new', repair: true }] }, 'only the fields of a session are kept');
  const broken = [
    (s) => ({ ...s, kind: 'topic' }),
    (s) => ({ ...s, kind: 'other' }),
    (s) => ({ ...s, queue: 'none' }),
    (s) => ({ ...s, queue: [null] }),
    (s) => ({ ...s, queue: [{ card: 'a1-soon' }] }),
    (s) => ({ ...s, queue: [{ card: 'toString' }] }),
    (s) => ({ ...s, queue: [{ id: 'a1-gap.daily.99', box: 1, from: 'new' }] }),
    (s) => ({ ...s, queue: [{ id: 7, box: 1, from: 'new' }] }),
    (s) => ({ ...s, queue: [{ id: gap[0], box: 6, from: 'new' }] }),
    (s) => ({ ...s, queue: [{ id: gap[0], box: '1', from: 'new' }] }),
    (s) => ({ ...s, queue: [{ id: gap[0], box: 1, from: 'later' }] }),
    (s) => ({ ...s, done: -1 }),
    (s) => ({ ...s, first: 1.5 }),
    (s) => ({ ...s, right: '2' }),
  ];
  broken.forEach((change, n) => assert.equal(daily(change), null, `broken session ${n}`));
  assert.equal(restoreSessions({ day, round: good }, content, day).round, null, 'a daily session is not a round');
  assert.deepEqual(restoreSessions({ day, round: { ...good, kind: 'more' } }, content, day).round, { ...good, kind: 'more' });
});
