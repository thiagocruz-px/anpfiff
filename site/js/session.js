// Session building and the course of a session. No DOM and no Node imports.
// A session is { kind, queue, done, first, right }: what is left to show, and three counts.
// An entry of the queue is a rule card, { card: topic id }, or a sentence, { id, box, from }.
// box gives the step of the exercise and is where an answer starts from. from is 'review'
// (due), 'new' (introduction set of a new topic), 'fresh' (unseen sentence of a known topic)
// or 'early' (not due yet). repair: true marks a failed sentence that has come back.
import { findSentence } from './content.js';
import { addDays, daysBetween } from './days.js';
import { shuffle } from './random.js';
import { GAPS, review } from './schedule.js';
import { markDay, streakOn } from './streak.js';

/** The most due reviews in one session. With more due reviews than fit, no new topic starts. */
export const REVIEW_CAP = 20;
/** The first sentences of a topic are its introduction set. */
export const INTRO = 6;
/** A failed sentence comes back after this many other exercises. */
export const REPAIR_AFTER = 4;

const RESULTS = ['correct', 'wrong', 'guessed'];
const has = Object.hasOwn;
/** The test for the contexts that are switched on in the settings. */
const switchedOn = (progress) => (item) => progress.settings.contexts[item.c] === true;
/** The due reviews that were answered on `today` so far. */
const reviewedOn = (progress, today) => (progress.reviewed.day === today ? progress.reviewed.count : 0);
/** The unseen sentences of the introduction set of a topic that pass `on`. */
const introLeft = (topic, progress, on) => topic.items.slice(0, INTRO).filter((item) => on(item) && !has(progress.boxes, item.id));

/**
 * True when the rule of a topic is not new to the learner: its introduction was finished, or
 * no sentence of its introduction set is left to see in the contexts that are on.
 */
export function isKnown(topic, progress) {
  return topic.written && (has(progress.introduced, topic.id) || introLeft(topic, progress, switchedOn(progress)).length === 0);
}

/** A topic for the topic list as { state, seen, due, boxes }: 'soon' (not written yet), 'new' or 'known', and counts of its sentences, also per box. */
export function topicState(topic, progress, today) {
  const seen = topic.items.filter((item) => has(progress.boxes, item.id)).map((item) => progress.boxes[item.id]);
  return {
    state: !topic.written ? 'soon' : isKnown(topic, progress) ? 'known' : 'new',
    seen: seen.length,
    due: seen.filter((entry) => entry.due <= today).length,
    boxes: GAPS.map((gap, i) => seen.filter((entry) => entry.box === i + 1).length),
  };
}

/** The sentences of written topics that pass `on`: `due` and `early` entries, the soonest due day and then the lower box first, and `unseen` { topic, item }. */
function sortOut(topics, progress, today, on) {
  const seen = [];
  const unseen = [];
  for (const topic of topics.filter((t) => t.written)) {
    for (const item of topic.items.filter(on)) {
      if (has(progress.boxes, item.id)) seen.push({ id: item.id, ...progress.boxes[item.id] });
      else unseen.push({ topic, item });
    }
  }
  seen.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.box - b.box));
  const entries = (from, test) => seen.filter(test).map(({ id, box }) => ({ id, box, from }));
  return { due: entries('review', (s) => s.due <= today), early: entries('early', (s) => s.due > today), unseen };
}

/** The unseen sentences of known topics as entries in box 2. The weakest topic comes first: the one whose seen sentences are in the lowest boxes on average. */
function freshOf(unseen, progress) {
  const known = unseen.filter(({ topic }) => isKnown(topic, progress));
  const weakness = (topic) => {
    const boxes = topic.items.filter((item) => has(progress.boxes, item.id)).map((item) => progress.boxes[item.id].box);
    return boxes.reduce((sum, box) => sum + box, 0) / (boxes.length || 1);
  };
  const topics = [...new Set(known.map(({ topic }) => topic))].sort((a, b) => weakness(a) - weakness(b));
  return topics.flatMap((topic) => known.filter((u) => u.topic === topic).map(({ item }) => ({ id: item.id, box: 2, from: 'fresh' })));
}

/** The introduction of a topic: its rule card, then the unseen sentences of its introduction set in box 1. */
const introduce = (topic, progress, on) => [{ card: topic.id }, ...introLeft(topic, progress, on).map((item) => ({ id: item.id, box: 1, from: 'new' }))];

/** A session of `fixed` entries, filled up from `filler` until it has `size` exercises. Rule cards do not count. */
function makeSession(kind, fixed, filler, size) {
  const room = Math.max(0, size - fixed.filter((entry) => !entry.card).length);
  return { kind, queue: [...fixed, ...filler.slice(0, room)], done: 0, first: 0, right: 0 };
}

/** The due reviews of a session: at most 20 and at most the session size, in random order when `random` is given. */
function reviewsOf(due, progress, random) {
  const reviews = due.slice(0, Math.min(REVIEW_CAP, progress.settings.sessionSize));
  return random ? shuffle(reviews, random) : reviews;
}

/**
 * The daily session. Its queue holds, in this order:
 * - the due reviews, the most overdue first, at most 20;
 * - a new topic, the first written one that is not known: its rule card and its introduction
 *   set in box 1. None on a day with more than 20 due reviews (those answered today count
 *   too), none while due reviews are left over, none beyond "new topics per day";
 * - fresh sentences of known topics in box 2, the weakest topic first, up to the session size.
 * A context that is switched off is left out. An introduction is never cut, so with 20
 * reviews and the size 24 the session has 26 exercises.
 */
export function buildSession(content, progress, { today, random } = {}) {
  const on = switchedOn(progress);
  const { due, unseen } = sortOut(content.topics, progress, today, on);
  const reviews = reviewsOf(due, progress, random);
  const introducedToday = Object.values(progress.introduced).filter((day) => day === today).length;
  const tooMany = due.length + reviewedOn(progress, today) > REVIEW_CAP || due.length > reviews.length;
  const allowed = tooMany ? 0 : Math.max(0, progress.settings.newTopicsPerDay - introducedToday);
  const newTopics = content.topics.filter((topic) => topic.written && !isKnown(topic, progress)).slice(0, allowed);
  const intros = newTopics.flatMap((topic) => introduce(topic, progress, on));
  return makeSession('daily', [...reviews, ...intros], freshOf(unseen, progress), progress.settings.sessionSize);
}

/**
 * A round for one topic: its due reviews, its rule card and introduction set when it is new,
 * its other unseen sentences in box 2, then its sentences that are not due yet. `context`
 * keeps one context; without it the settings count. A topic that is not written is empty.
 */
export function buildTopicRound(content, progress, topicId, { today, context = null, random } = {}) {
  const topic = content.topics.find((t) => t.id === topicId);
  if (!topic?.written) return makeSession('topic', [], [], 0);
  const on = context ? (item) => item.c === context : switchedOn(progress);
  const { due, early, unseen } = sortOut([topic], progress, today, on);
  const intro = isKnown(topic, progress) ? [] : introduce(topic, progress, on);
  const rest = unseen.filter(({ item }) => !intro.some((entry) => entry.id === item.id)).map(({ item }) => ({ id: item.id, box: 2, from: 'fresh' }));
  return makeSession('topic', [...reviewsOf(due, progress, random), ...intro], [...rest, ...early], progress.settings.sessionSize);
}

/** "Practise more": the due reviews that are left, fresh sentences of known topics, then sentences that are not due yet. No new topic. */
export function buildMoreRound(content, progress, { today, random } = {}) {
  const { due, early, unseen } = sortOut(content.topics, progress, today, switchedOn(progress));
  return makeSession('more', reviewsOf(due, progress, random), [...freshOf(unseen, progress), ...early], progress.settings.sessionSize);
}

/** The entry to show next, or null when the session is finished. */
export function nextEntry(session) {
  return session.queue[0] ?? null;
}

/** The exercises of a session as { done, left }; rule cards do not count. "7 of 24" is done + 1 of done + left. */
export function sessionCount(session) {
  return { done: session.done, left: session.queue.filter((entry) => !entry.card).length };
}

/** The progress after the answer to an entry. */
function applyResult(content, progress, entry, result, today) {
  // A sentence that came back is in box 1 and due tomorrow already. Extra practice of a
  // sentence that is not due moves no box up: a correct answer counts once per due day.
  if (entry.repair || (entry.from === 'early' && result !== 'wrong')) return progress;
  const boxes = { ...progress.boxes, [entry.id]: review(entry.box, result, today, progress.settings.examDate) };
  const reviewed = entry.from === 'review' ? { day: today, count: reviewedOn(progress, today) + 1 } : progress.reviewed;
  const next = { ...progress, boxes, reviewed };
  const { topic } = findSentence(content, entry.id);
  if (has(progress.introduced, topic.id) || introLeft(topic, next, switchedOn(next)).length > 0) return next;
  return { ...next, introduced: { ...progress.introduced, [topic.id]: today } };
}

/**
 * Close the entry that nextEntry gave and return the new { progress, session }. `result` is
 * 'correct', 'wrong' or 'guessed' ("I guessed"); a rule card has none.
 * - The answer moves the sentence between the boxes (review in schedule.js).
 * - A failed sentence comes back after four other exercises, as the same exercise, until it
 *   is answered correctly once. It stays in box 1 and is due the next day.
 * - A topic is introduced when the last sentence of its introduction set is answered.
 * - done counts every exercise, first the first tries and right the correct first tries.
 */
export function record(content, progress, session, result, today) {
  const [entry, ...queue] = session.queue;
  if (!entry) return { progress, session };
  if (entry.card) return { progress, session: { ...session, queue } };
  if (!RESULTS.includes(result)) throw new TypeError(`the result must be one of ${RESULTS.join(', ')}`);
  const again = entry.repair === true;
  const wrong = result === 'wrong';
  if (wrong) {
    let at = 0;
    for (let others = 0; at < queue.length && others < REPAIR_AFTER; at++) others += queue[at].card ? 0 : 1;
    queue.splice(at, 0, { ...entry, repair: true });
  }
  const counts = { done: session.done + 1, first: session.first + (again ? 0 : 1), right: session.right + (again || wrong ? 0 : 1) };
  return { progress: applyResult(content, progress, entry, result, today), session: { ...session, queue, ...counts } };
}

/**
 * The summary of a session: { done, accuracy, dueTomorrow, streak, daysToExam }. accuracy is
 * the share of first tries that were correct (null without one). daysToExam is null without
 * an exam ahead. Call markDay first, so that the streak has the finished session.
 */
export function summary(content, progress, session, today) {
  const { examDate } = progress.settings;
  const left = examDate ? daysBetween(today, examDate) : -1;
  return {
    done: session.done,
    accuracy: session.first > 0 ? session.right / session.first : null,
    dueTomorrow: sortOut(content.topics, progress, addDays(today, 1), switchedOn(progress)).due.length,
    streak: streakOn(progress, today),
    daysToExam: left >= 0 ? left : null,
  };
}

/**
 * The progress after a session has ended. A daily session or a "Practise more" round with at
 * least one exercise is the finished session of the day (markDay). A round for one topic is
 * not: the daily session is still offered after it.
 */
export function finishSession(progress, session, today) {
  return session.kind !== 'topic' && session.done > 0 ? markDay(progress, today) : progress;
}

const FROM = ['review', 'new', 'fresh', 'early'];
const isCount = (value, min, max = Infinity) => Number.isInteger(value) && value >= min && value <= max;

/** A saved session of one of `kinds` with only the fields of a session, or null when the content does not have all its topics and sentences. */
function restore(value, content, kinds) {
  const isObject = (v) => v !== null && typeof v === 'object';
  if (!isObject(value) || !kinds.includes(value.kind) || !Array.isArray(value.queue)) return null;
  if (![value.done, value.first, value.right].every((n) => isCount(n, 0))) return null;
  const queue = value.queue.map((entry) => {
    if (!isObject(entry)) return null;
    if (has(entry, 'card')) return content.topics.some((topic) => topic.id === entry.card && topic.card) ? { card: entry.card } : null;
    if (typeof entry.id !== 'string' || !findSentence(content, entry.id) || !isCount(entry.box, 1, GAPS.length) || !FROM.includes(entry.from)) return null;
    return { id: entry.id, box: entry.box, from: entry.from, ...(entry.repair === true ? { repair: true } : {}) };
  });
  return queue.includes(null) ? null : { kind: value.kind, queue, done: value.done, first: value.first, right: value.right };
}

/**
 * The sessions to go on with after the page was closed, from the value that it saved with
 * saveSessions: { day, daily, round }. daily is the daily session of `today`, also when it is
 * finished, and round is a round for one topic or a "Practise more" round. A session is null
 * when it was saved on another day, when it is not a session, or when it names a topic or a
 * sentence that the content does not have.
 */
export function restoreSessions(saved, content, today) {
  const kept = saved !== null && typeof saved === 'object' && saved.day === today ? saved : {};
  return { day: today, daily: restore(kept.daily, content, ['daily']), round: restore(kept.round, content, ['topic', 'more']) };
}
