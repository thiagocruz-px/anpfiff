// Local calendar days as texts such as '2027-03-14'. No DOM and no Node imports.
// No module reads the system time. The page makes one clock, `() => new Date()`, and passes
// `today(clock)` to the functions that need the date; a test passes a clock that it can move.

const DAY = 86400000;
/** A day as a count of days, so that sums do not depend on summer time. */
const count = (day) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8))) / DAY;

/** The local calendar day of a Date. */
export function dayOf(date) {
  const pad = (n, length) => String(n).padStart(length, '0');
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

/** Today's day. `clock()` returns the current time as a Date or in milliseconds. */
export function today(clock) {
  return dayOf(new Date(clock()));
}

/** The day `n` days after `day`, or before it when n is negative. */
export function addDays(day, n) {
  return new Date((count(day) + n) * DAY).toISOString().slice(0, 10);
}

/** The number of days from one day to another; negative when `to` is the earlier one. */
export function daysBetween(from, to) {
  return count(to) - count(from);
}

/** True for a text that names a real calendar day, such as '2027-03-14'. */
export function isDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}
