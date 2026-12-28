import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, dayOf, daysBetween, isDay, today } from '../site/js/days.js';

test('a day is the local calendar day, up to midnight', () => {
  assert.equal(dayOf(new Date(2027, 0, 5, 23, 59, 59)), '2027-01-05');
  assert.equal(dayOf(new Date(2027, 0, 6, 0, 0, 0)), '2027-01-06');
  assert.equal(dayOf(new Date(2027, 11, 31, 12)), '2027-12-31');
});

test('today comes from the injected clock, which a test can move', () => {
  let now = new Date(2027, 2, 14, 8, 30);
  const clock = () => now;
  assert.equal(today(clock), '2027-03-14');
  now = new Date(2027, 2, 15, 0, 5);
  assert.equal(today(clock), '2027-03-15');
  assert.equal(today(() => new Date(2027, 2, 16, 7).getTime()), '2027-03-16', 'a clock in milliseconds');
});

test('addDays and daysBetween count calendar days over months, leap days and summer time', () => {
  assert.equal(addDays('2027-01-31', 1), '2027-02-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-12-31', 30), '2028-01-30');
  assert.equal(addDays('2027-03-27', 2), '2027-03-29', 'over the change to summer time');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2);
  assert.equal(daysBetween('2027-10-30', '2027-11-01'), 2);
  assert.equal(daysBetween('2027-01-05', '2027-01-05'), 0);
  assert.equal(daysBetween('2027-01-05', '2027-01-01'), -4);
});

test('isDay accepts real calendar days only', () => {
  for (const day of ['2027-03-14', '2028-02-29']) assert.equal(isDay(day), true, day);
  for (const day of ['2027-02-29', '2027-13-01', '2027-3-14', '14.03.2027', '', null, 20270314]) assert.equal(isDay(day), false, String(day));
});
