// The review schedule: five boxes. No DOM and no Node imports.
import { addDays, daysBetween } from './days.js';

/** The days until the next review for boxes 1 to 5. */
export const GAPS = [1, 3, 7, 14, 30];

/**
 * The longest gap in days that the exam date allows: the smaller of 30 days and 20% of the
 * days left, and at least 1. Without an exam date, or on and after the exam day, it is 30.
 */
export function longestGap(today, examDate) {
  const left = examDate ? daysBetween(today, examDate) : 0;
  return left > 0 ? Math.max(1, Math.min(GAPS.at(-1), Math.floor(left / 5))) : GAPS.at(-1);
}

/** The days until the next review of a sentence in a box. No gap is longer than the exam date allows. */
export function gapOf(box, today, examDate) {
  return Math.min(GAPS[box - 1], longestGap(today, examDate));
}

/**
 * The { box, due } of a sentence after an answer given in `box`: 'correct' moves it up one
 * box, 'wrong' moves it to box 1 and 'guessed' ("I guessed") keeps it where it is.
 */
export function review(box, result, today, examDate) {
  const next = result === 'wrong' ? 1 : result === 'guessed' ? box : Math.min(box + 1, GAPS.length);
  return { box: next, due: addDays(today, gapOf(next, today, examDate)) };
}

/**
 * The step of the exercise ladder for a box: box 1 is step 1, box 2 is step 2 and boxes 3 to 5
 * are step 3. A topic in "recognise" mode stops at step 2, unless the setting "typing for the
 * A2 extra topics" (`typeExtra`) is on.
 */
export function stepOf(box, topic, settings) {
  const step = Math.min(box, 3);
  return topic.mode === 'recognise' && !settings.typeExtra ? Math.min(step, 2) : step;
}
