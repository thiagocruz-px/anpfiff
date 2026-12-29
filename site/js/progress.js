// The saved progress: one versioned JSON value. No DOM and no Node imports. The store is
// injected: anything with getItem and setItem, as localStorage has them.
import { isDay } from './days.js';

export const VERSION = 1;
export const STORE_KEY = 'deutsch-grammar.progress';
/** The sessions that are open are kept under their own key: they are not part of an export. */
export const SESSION_KEY = 'deutsch-grammar.session';
export const CONTEXTS = ['daily', 'it', 'fb'];
/** The smallest and the largest value of the two number settings. */
export const LIMITS = { sessionSize: [6, 60], newTopicsPerDay: [0, 3] };

/** The starting value: nothing learned, and the settings of the design. */
export function startProgress() {
  return {
    version: VERSION,
    boxes: {}, // sentence id → { box: 1 to 5, due: the day of its next review }
    introduced: {}, // topic id → the day on which its introduction was finished
    reviewed: { day: null, count: 0 }, // the due reviews answered on the last day of practice
    lookups: {}, // word → { n, meaning, note }: its look-ups before an answer, and the gloss shown last
    streak: { count: 0, last: null, forgiven: null }, // days in a row, the last day, the missed day forgiven last
    settings: {
      examDate: null, // a day, or null
      sessionSize: 24,
      newTopicsPerDay: 1,
      contexts: { daily: true, it: true, fb: true },
      typeExtra: false, // typing for the A2 extra topics
      englishFirst: false, // show English before answering
    },
  };
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isCount = (v, min, max = Infinity) => Number.isInteger(v) && v >= min && v <= max;
const hasKeys = (v, keys) => isObject(v) && Object.keys(v).sort().join() === [...keys].sort().join();
const isMap = (v, test) => isObject(v) && Object.values(v).every(test);
const isDayOrNull = (v) => v === null || isDay(v);

/** Why a settings value cannot be used, or null when it can. */
export function settingsProblem(settings) {
  const start = startProgress().settings;
  if (!hasKeys(settings, Object.keys(start))) return 'the settings do not have the expected fields';
  if (!isDayOrNull(settings.examDate)) return 'the exam date must be a day such as 2027-03-14, or empty';
  for (const [name, [min, max]] of Object.entries(LIMITS)) {
    if (!isCount(settings[name], min, max)) return `${name} must be a whole number from ${min} to ${max}`;
  }
  if (!hasKeys(settings.contexts, CONTEXTS) || !isMap(settings.contexts, (v) => typeof v === 'boolean')) return 'contexts must switch daily, it and fb on or off';
  if (!Object.values(settings.contexts).includes(true)) return 'at least one context must be on';
  if (typeof settings.typeExtra !== 'boolean' || typeof settings.englishFirst !== 'boolean') return 'typeExtra and englishFirst must be true or false';
  return null;
}

/** Why a value cannot be used as progress, or null when it can. */
function progressProblem(value) {
  if (!isObject(value) || !isCount(value.version, 1)) return 'it is not a progress file of this page';
  if (value.version > VERSION) return `it comes from a newer version of the page (format ${value.version}; this page reads format ${VERSION})`;
  if (!hasKeys(value, Object.keys(startProgress()))) return 'it does not have the expected fields';
  if (!isMap(value.boxes, (v) => hasKeys(v, ['box', 'due']) && isCount(v.box, 1, 5) && isDay(v.due))) return 'boxes must give each sentence a box from 1 to 5 and a due day';
  if (!isMap(value.introduced, isDay)) return 'introduced must give each topic a day';
  if (!isMap(value.lookups, (v) => hasKeys(v, ['n', 'meaning', 'note']) && isCount(v.n, 1) && typeof v.meaning === 'string' && typeof v.note === 'string')) {
    return 'lookups must give each word a count, a meaning and a note';
  }
  const { reviewed, streak } = value;
  if (!hasKeys(reviewed, ['day', 'count']) || !isDayOrNull(reviewed.day) || !isCount(reviewed.count, 0)) return 'reviewed must be a day and a count';
  if (!hasKeys(streak, ['count', 'last', 'forgiven']) || !isCount(streak.count, 0) || !isDayOrNull(streak.last) || !isDayOrNull(streak.forgiven)) return 'the streak is not valid';
  return settingsProblem(value.settings);
}

/** The progress as a text for the export file. */
export function exportProgress(progress) {
  return JSON.stringify(progress, null, 2);
}

/**
 * Read an exported text. Returns { progress, error }: the progress and null, or null and the
 * reason why the text is refused (not JSON, a broken value, or a newer format).
 */
export function importProgress(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { progress: null, error: 'the text is not valid JSON' };
  }
  const error = progressProblem(value);
  return error ? { progress: null, error } : { progress: value, error: null };
}

/**
 * The progress in the store as { progress, error }. An empty store gives the starting value.
 * A stored value that cannot be used also gives the starting value, with the reason in
 * `error`; it stays in the store until saveProgress replaces it, so the page can warn first.
 */
export function loadProgress(store) {
  const text = store.getItem(STORE_KEY);
  if (text === null || text === undefined) return { progress: startProgress(), error: null };
  const { progress, error } = importProgress(text);
  return { progress: progress ?? startProgress(), error };
}

/** Write the progress to the store. */
export function saveProgress(store, progress) {
  store.setItem(STORE_KEY, JSON.stringify(progress));
}

/**
 * Write the sessions that are open to the store, so that a closed page goes on where it was:
 * { day, daily, round }, the value that restoreSessions of session.js reads. null removes them.
 */
export function saveSessions(store, sessions) {
  store.setItem(SESSION_KEY, JSON.stringify(sessions));
}

/** The value that saveSessions wrote, or null when the store has none that can be read. restoreSessions checks it. */
export function loadSessions(store) {
  try {
    return JSON.parse(store.getItem(SESSION_KEY) ?? 'null');
  } catch {
    return null;
  }
}

/** Reset: write the starting value to the store, remove the open sessions and return the starting value. */
export function resetProgress(store) {
  const progress = startProgress();
  saveProgress(store, progress);
  saveSessions(store, null);
  return progress;
}

/**
 * The progress with some settings changed, for example { sessionSize: 30 } or
 * { contexts: { fb: false } }. Throws a RangeError with the reason when a value is not allowed.
 */
export function changeSettings(progress, changes) {
  const settings = { ...progress.settings, ...changes, contexts: { ...progress.settings.contexts, ...changes.contexts } };
  const problem = settingsProblem(settings);
  if (problem) throw new RangeError(problem);
  return { ...progress, settings };
}
