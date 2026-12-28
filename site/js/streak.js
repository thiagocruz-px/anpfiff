// The streak: days in a row with a finished session. No DOM and no Node imports.
import { addDays, daysBetween } from './days.js';

/** True when a missed day is forgiven: no other missed day was forgiven in the 7 days before it. */
const forgives = (streak, missed) => streak.forgiven === null || daysBetween(streak.forgiven, missed) >= 7;

/**
 * The progress after a session was finished on `today`. A new day adds one to the streak. One
 * missed day a week does not break it; a second one in that week, or two days in a row, starts
 * the streak again at 1. A second session on the same day changes nothing.
 */
export function markDay(progress, today) {
  const { count, last, forgiven } = progress.streak;
  const gap = last === null ? Infinity : daysBetween(last, today);
  if (gap <= 0) return progress;
  const missed = addDays(today, -1);
  if (gap === 1) return { ...progress, streak: { count: count + 1, last: today, forgiven } };
  if (gap === 2 && forgives(progress.streak, missed)) return { ...progress, streak: { count: count + 1, last: today, forgiven: missed } };
  return { ...progress, streak: { count: 1, last: today, forgiven } };
}

/** The streak to show on `today`: 0 when it is broken, and the count while today's session can still continue it. */
export function streakOn(progress, today) {
  const { count, last } = progress.streak;
  if (last === null) return 0;
  const gap = daysBetween(last, today);
  return gap <= 1 || (gap === 2 && forgives(progress.streak, addDays(today, -1))) ? count : 0;
}

/** True when a session was finished today, so the page shows the summary and "Practise more". */
export function doneToday(progress, today) {
  return progress.streak.last === today;
}
