import assert from 'node:assert/strict';
import test from 'node:test';
import { SESSION_KEY, STORE_KEY, VERSION, changeSettings, exportProgress, importProgress, loadProgress, loadSessions, resetProgress, saveProgress, saveSessions, settingsProblem, startProgress } from '../site/js/progress.js';
import { memoryStore } from './fixture.js';

/** A progress with something in every part. */
function used() {
  return {
    version: 1,
    boxes: { 'a1-akkusativ.it.03': { box: 3, due: '2027-01-11' }, 'a1-verbzweit.fb.02': { box: 1, due: '2027-01-05' } },
    introduced: { 'a1-verbzweit': '2027-01-04' },
    reviewed: { day: '2027-01-05', count: 2 },
    lookups: { Datei: { n: 3, meaning: 'file', note: 'die Datei, -en' }, heute: { n: 1, meaning: 'today', note: '' } },
    streak: { count: 2, last: '2027-01-05', forgiven: null },
    settings: { examDate: '2027-06-12', sessionSize: 30, newTopicsPerDay: 2, contexts: { daily: true, it: true, fb: false }, typeExtra: true, englishFirst: true },
  };
}
const refused = (change) => {
  const value = used();
  change(value);
  return importProgress(JSON.stringify(value));
};

test('the starting value holds nothing learned and the settings of the design', () => {
  assert.deepEqual(startProgress(), {
    version: VERSION,
    boxes: {},
    introduced: {},
    reviewed: { day: null, count: 0 },
    lookups: {},
    streak: { count: 0, last: null, forgiven: null },
    settings: { examDate: null, sessionSize: 24, newTopicsPerDay: 1, contexts: { daily: true, it: true, fb: true }, typeExtra: false, englishFirst: false },
  });
  assert.notEqual(startProgress().boxes, startProgress().boxes, 'every call gives a new value');
});

test('export and import round-trip', () => {
  for (const progress of [startProgress(), used()]) {
    const text = exportProgress(progress);
    assert.equal(typeof text, 'string');
    assert.deepEqual(importProgress(text), { progress, error: null });
    assert.equal(exportProgress(importProgress(text).progress), text);
  }
});

test('an import of a broken value is refused with a reason', () => {
  for (const text of ['', '{', 'not json', undefined]) assert.deepEqual(importProgress(text), { progress: null, error: 'the text is not valid JSON' }, String(text));
  for (const text of ['null', '[]', '"text"', '7', '{}', '{"version": "1"}', '{"version": 0}', '{"version": 1.5}']) {
    assert.deepEqual(importProgress(text), { progress: null, error: 'it is not a progress file of this page' }, text);
  }
  const cases = [
    [(p) => delete p.streak, /expected fields/],
    [(p) => (p.extra = 1), /expected fields/],
    [(p) => (p.boxes.x = { box: 6, due: '2027-01-05' }), /boxes must give each sentence a box from 1 to 5 and a due day/],
    [(p) => (p.boxes.x = { box: 2, due: '2027-02-30' }), /boxes must/],
    [(p) => (p.boxes.x = { box: 2, due: '2027-01-05', lapses: 1 }), /boxes must/],
    [(p) => (p.introduced.x = true), /introduced must give each topic a day/],
    [(p) => (p.reviewed = { day: 'today', count: 1 }), /reviewed must be a day and a count/],
    [(p) => (p.lookups.x = 3), /lookups must give each word a count, a meaning and a note/],
    [(p) => (p.streak.count = -1), /the streak is not valid/],
    [(p) => delete p.settings.typeExtra, /the settings do not have the expected fields/],
    [(p) => (p.settings.examDate = '12.06.2027'), /the exam date must be a day/],
    [(p) => (p.settings.sessionSize = 5), /sessionSize must be a whole number from 6 to 60/],
    [(p) => (p.settings.newTopicsPerDay = 4), /newTopicsPerDay must be a whole number from 0 to 3/],
    [(p) => (p.settings.contexts.fb = 'off'), /contexts must switch daily, it and fb on or off/],
    [(p) => (p.settings.contexts = { daily: false, it: false, fb: false }), /at least one context must be on/],
    [(p) => (p.settings.englishFirst = 1), /typeExtra and englishFirst must be true or false/],
  ];
  for (const [change, reason] of cases) {
    const { progress, error } = refused(change);
    assert.equal(progress, null, String(change));
    assert.match(error, reason, String(change));
  }
});

test('an import of a value from a newer version is refused with a reason', () => {
  assert.deepEqual(refused((p) => (p.version = 2)), { progress: null, error: 'it comes from a newer version of the page (format 2; this page reads format 1)' });
  assert.match(importProgress('{"version": 9, "cards": {}}').error, /newer version/);
});

test('progress is saved to and loaded from an injected store', () => {
  const store = memoryStore();
  assert.deepEqual(loadProgress(store), { progress: startProgress(), error: null }, 'an empty store gives the starting value');
  saveProgress(store, used());
  assert.equal(store.getItem(STORE_KEY), JSON.stringify(used()), 'one JSON value under one key');
  assert.deepEqual(loadProgress(store), { progress: used(), error: null });
  assert.deepEqual(loadProgress({ getItem: () => undefined }), { progress: startProgress(), error: null });
});

test('a stored value that cannot be used gives the starting value and the reason, and stays in the store', () => {
  const store = memoryStore();
  store.setItem(STORE_KEY, '{"version": 3}');
  const { progress, error } = loadProgress(store);
  assert.deepEqual(progress, startProgress());
  assert.match(error, /newer version/);
  assert.equal(store.getItem(STORE_KEY), '{"version": 3}');
  store.setItem(STORE_KEY, 'broken');
  assert.deepEqual(loadProgress(store), { progress: startProgress(), error: 'the text is not valid JSON' });
});

test('reset writes the starting value and returns it', () => {
  const store = memoryStore();
  saveProgress(store, used());
  saveSessions(store, { day: '2027-01-05', daily: null, round: null });
  assert.deepEqual(resetProgress(store), startProgress());
  assert.deepEqual(loadProgress(store), { progress: startProgress(), error: null });
  assert.equal(loadSessions(store), null, 'the open sessions go with the progress');
});

test('the open sessions are saved under their own key and are not part of the progress', () => {
  const store = memoryStore();
  assert.equal(loadSessions(store), null, 'an empty store has none');
  const sessions = { day: '2027-01-05', daily: { kind: 'daily', queue: [{ card: 'a1-akkusativ' }], done: 0, first: 0, right: 0 }, round: null };
  saveSessions(store, sessions);
  assert.deepEqual(loadSessions(store), sessions);
  assert.equal(store.getItem(SESSION_KEY), JSON.stringify(sessions));
  assert.deepEqual(loadProgress(store), { progress: startProgress(), error: null });
  store.setItem(SESSION_KEY, '{broken');
  assert.equal(loadSessions(store), null, 'a text that is not JSON gives none');
});

test('changeSettings changes the named settings and refuses a value that is not allowed', () => {
  const start = startProgress();
  const changed = changeSettings(start, { examDate: '2027-06-12', sessionSize: 30, newTopicsPerDay: 0, contexts: { fb: false }, typeExtra: true, englishFirst: true });
  assert.deepEqual(changed.settings, { examDate: '2027-06-12', sessionSize: 30, newTopicsPerDay: 0, contexts: { daily: true, it: true, fb: false }, typeExtra: true, englishFirst: true });
  assert.deepEqual(start, startProgress(), 'the progress before is not changed');
  assert.deepEqual({ ...changed, settings: start.settings }, start, 'only the settings change');
  assert.equal(settingsProblem(changed.settings), null);
  assert.throws(() => changeSettings(start, { sessionSize: 100 }), { name: 'RangeError', message: 'sessionSize must be a whole number from 6 to 60' });
  assert.throws(() => changeSettings(start, { contexts: { daily: false, it: false, fb: false } }), /at least one context must be on/);
  assert.throws(() => changeSettings(start, { examDate: 'soon' }), /the exam date must be a day/);
  assert.throws(() => changeSettings(start, { volume: 3 }), /expected fields/);
});
