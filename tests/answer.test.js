import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptAnswer, accepted, checkAnswer, retypeOk, sameWords, wordDiff } from '../site/js/answer.js';

const gift = {
  de: 'Das Geschenk ist {für} meine Großmutter.',
  en: 'The present is for my grandmother.',
  cue: 'for',
  opts: { von: 'von means from; the present goes to her.', mit: 'mit means with.' },
};
const ill = {
  de: 'Ich bleibe zu Hause, weil ich krank bin.',
  en: 'I am staying at home because I am ill.',
  bad: { 'Ich bleibe zu Hause, weil ich bin krank.': 'In a weil clause the verb goes to the end.' },
  alt: ['Weil ich krank bin, bleibe ich zu Hause.'],
};
const check = (type, item, input) => checkAnswer({ type, item }, input);
const right = { verdict: 'correct', slips: [], reason: null, diff: null, accepted: false };
const same = (text) => text.split(' ').map((word) => ({ op: 'same', word }));

test('sameWords ignores capitals and punctuation, and ae, oe, ue and ss count as ä, ö, ü and ß', () => {
  assert.equal(sameWords('Für die Größe: schön, süß!', 'fuer die groesse schoen suess'), true);
  assert.equal(sameWords('Ärger, Öl und Übung', 'aerger oel und uebung'), true);
  assert.equal(sameWords('Die neue Frau', 'Die neue Frau.'), true, 'a real ue stays as it is on both sides');
  assert.equal(sameWords('Wie geht’s?', "wie geht's"), true);
  assert.equal(sameWords('scho\u0308n', 'schön'), true, 'a letter typed with a separate accent sign');
  assert.equal(sameWords('für', 'fur'), false);
  assert.deepEqual(accepted(ill), ['Ich bleibe zu Hause, weil ich krank bin.', 'Weil ich krank bin, bleibe ich zu Hause.']);
});

test('a chosen option is correct only when it is the answer, and a wrong option has its reason', () => {
  assert.deepEqual(check('choose-form', gift, 'für'), { ...right, given: 'für' });
  assert.deepEqual(check('choose-form', gift, 'von'), { ...right, verdict: 'wrong', given: 'von', reason: gift.opts.von });
  assert.deepEqual(check('choose-sentence', ill, ill.de), { ...right, given: ill.de });
  const wrong = Object.keys(ill.bad)[0];
  assert.deepEqual(check('choose-sentence', ill, wrong), { ...right, verdict: 'wrong', given: wrong, reason: ill.bad[wrong] });
  const spelling = { de: 'Ich weiß, {dass} er kommt.', opts: { daß: 'Old spelling.', das: 'das is the article.' } };
  assert.equal(check('choose-form', spelling, 'daß').verdict, 'wrong', 'an option is taken as it is written');
  assert.deepEqual([check('choose-form', gift, 'toString').verdict, check('choose-form', gift, 'toString').reason], ['wrong', null]);
});

test('a typed form: umlauts can be written out, and a wrong capital letter is a slip', () => {
  for (const input of ['für', '  für ', 'fuer']) assert.deepEqual(check('type-form', gift, input), { ...right, given: input.trim() }, input);
  assert.deepEqual(check('type-form', gift, 'Für'), { ...right, given: 'Für', slips: [{ type: 'capital', typed: 'Für', correct: 'für' }] });
  assert.deepEqual(check('type-form', gift, 'Von'), { ...right, verdict: 'wrong', given: 'Von', reason: gift.opts.von }, 'a typed wrong option has its reason too');
  assert.deepEqual(check('type-form', gift, 'fur'), { ...right, verdict: 'wrong', given: 'fur' });
  assert.equal(check('type-form', gift, '').verdict, 'wrong');
  const two = { de: 'Ich gehe {zum Arzt}.', opts: { 'zu Arzt': 'x', 'zur Arzt': 'y' }, alt: ['Ich gehe zu dem Arzt.'] };
  assert.equal(check('type-form', two, 'zum  Arzt').verdict, 'correct');
  assert.equal(check('type-form', two, 'zu dem Arzt').verdict, 'correct', 'a fill that gives an alt sentence');
  assert.equal(check('type-form', two, 'zum').verdict, 'wrong');
});

test('a typed sentence: capitals and a missing comma are slips, other punctuation does not count', () => {
  assert.deepEqual(check('type-sentence', gift, 'Das Geschenk ist fuer meine Grossmutter'), { ...right, given: 'Das Geschenk ist fuer meine Grossmutter' });
  assert.deepEqual(check('type-sentence', gift, 'das geschenk ist für meine Großmutter!').slips, [{ type: 'capital', typed: 'das', correct: 'Das' }, { type: 'capital', typed: 'geschenk', correct: 'Geschenk' }]);
  assert.deepEqual(check('type-sentence', ill, 'Ich bleibe zu Hause weil ich krank bin.').slips, [{ type: 'comma', after: 'Hause' }]);
  assert.deepEqual(check('type-sentence', ill, 'ich bleibe zu hause weil ich krank bin').slips, [{ type: 'capital', typed: 'ich', correct: 'Ich' }, { type: 'capital', typed: 'hause', correct: 'Hause' }, { type: 'comma', after: 'Hause' }]);
  for (const input of [ill.de, 'Ich bleibe zu Hause , weil ich krank bin', 'Ich bleibe, zu Hause, weil ich krank bin.']) assert.deepEqual(check('type-sentence', ill, input).slips, [], input);
});

test('the alt sentences of a sentence are accepted, with their own slips', () => {
  assert.deepEqual(check('type-sentence', ill, 'Weil ich krank bin, bleibe ich zu Hause.'), { ...right, given: 'Weil ich krank bin, bleibe ich zu Hause.' });
  assert.deepEqual(check('type-sentence', ill, 'weil ich krank bin bleibe ich zu Hause').slips, [{ type: 'capital', typed: 'weil', correct: 'Weil' }, { type: 'comma', after: 'bin' }]);
  assert.equal(check('tiles', ill, ['weil', 'ich', 'krank', 'bin', 'bleibe', 'ich', 'zu', 'Hause']).verdict, 'correct');
});

test('tiles are checked as words in order, without slips', () => {
  const words = ['ich', 'bleibe', 'zu', 'Hause', 'weil', 'ich', 'krank', 'bin'];
  assert.deepEqual(check('tiles', ill, words), { ...right, given: words.join(' ') });
  const wrong = ['ich', 'bleibe', 'zu', 'Hause', 'weil', 'ich', 'bin', 'krank'];
  assert.deepEqual(check('tiles', ill, wrong), { ...right, verdict: 'wrong', given: wrong.join(' '), reason: 'In a weil clause the verb goes to the end.' });
  assert.equal(check('tiles', ill, []).verdict, 'wrong');
});

test('a typed sentence that differs gives a word-by-word difference from the nearest correct sentence', () => {
  const outcome = check('type-sentence', ill, 'Ich bleibe Hause, weil ich bin krank');
  assert.deepEqual([outcome.verdict, outcome.reason, outcome.accepted], ['wrong', null, false]);
  assert.deepEqual(outcome.diff, [...same('Ich bleibe'), { op: 'missing', word: 'zu' }, ...same('Hause weil ich'), { op: 'extra', word: 'bin' }, ...same('krank'), { op: 'missing', word: 'bin' }]);
  const nearAlt = check('type-sentence', ill, 'Weil ich krank bin, ich bleibe zu Hause.');
  assert.deepEqual(nearAlt.diff, [...same('Weil ich krank bin'), { op: 'extra', word: 'ich' }, ...same('bleibe'), { op: 'missing', word: 'ich' }, ...same('zu Hause')], 'the difference is from the alt sentence, which is nearer');
  assert.equal(check('type-sentence', ill, 'Ich bleibe zu Hause, weil ich bin krank.').reason, 'In a weil clause the verb goes to the end.');
  assert.equal(check('type-sentence', gift, 'Das Geschenk ist von meine Großmutter.').reason, gift.opts.von, 'the wrong fill of a gap sentence is found in a typed sentence');
  assert.deepEqual(check('type-sentence', gift, '').diff, 'Das Geschenk ist für meine Großmutter'.split(' ').map((word) => ({ op: 'missing', word })));
});

test('wordDiff compares words without capitals, punctuation and the way umlauts are typed', () => {
  assert.deepEqual(wordDiff('heute Spielt die mannschaft', 'Heute spielt die Mannschaft.'), same('Heute spielt die Mannschaft'));
  assert.deepEqual(wordDiff('Ich brauche ein neuen Laptop', 'Ich brauche einen neuen Laptop.'), [...same('Ich brauche'), { op: 'extra', word: 'ein' }, { op: 'missing', word: 'einen' }, ...same('neuen Laptop')]);
  assert.deepEqual(wordDiff('', 'Hallo!'), [{ op: 'missing', word: 'Hallo' }]);
  assert.deepEqual(wordDiff('Hallo du', ''), [{ op: 'extra', word: 'Hallo' }, { op: 'extra', word: 'du' }]);
});

test('"My answer was also right" turns a typed sentence that differs into a correct answer', () => {
  const outcome = check('type-sentence', ill, 'Ich bleibe daheim, weil ich krank bin.');
  const also = acceptAnswer(outcome);
  assert.deepEqual([also.verdict, also.accepted, also.given], ['correct', true, 'Ich bleibe daheim, weil ich krank bin.']);
  assert.equal(outcome.verdict, 'wrong', 'the first outcome is not changed');
  const form = check('type-form', gift, 'von');
  assert.equal(acceptAnswer(form), form, 'a wrong form cannot be turned');
  const correct = check('type-sentence', ill, ill.de);
  assert.equal(acceptAnswer(correct), correct);
});

test('the correct form that is typed once after a wrong typed answer is checked as an answer', () => {
  assert.equal(retypeOk({ type: 'type-form', item: gift }, 'fuer'), true);
  assert.equal(retypeOk({ type: 'type-form', item: gift }, 'von'), false);
  assert.equal(retypeOk({ type: 'type-sentence', item: ill }, 'ich bleibe zu hause weil ich krank bin'), true);
});
