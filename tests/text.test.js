import assert from 'node:assert/strict';
import test from 'node:test';
import { chunks, fillGap, isNumber, parseGap, plainWords, tokenize } from '../site/js/text.js';

const words = (de) => tokenize(de).map((t) => t.word);

test('a word is a chunk without its surrounding punctuation', () => {
  assert.deepEqual(words('„Hast du die E-Mail?“, fragt er – um 9.15 Uhr.'), ['Hast', 'du', 'die', 'E-Mail', 'fragt', 'er', '', 'um', '9.15', 'Uhr']);
  assert.deepEqual(tokenize('(USB-Stick),'), [{ lead: '(', word: 'USB-Stick', trail: '),', n: 1, gap: false }]);
  assert.deepEqual(tokenize('–'), [{ lead: '–', word: '', trail: '', n: 0, gap: false }]);
});

test('chunks reads any text, also one with braces that the learner typed', () => {
  assert.deepEqual(chunks('Hallo, {du}!'), [{ lead: '', word: 'Hallo', trail: ',', from: 0, to: 5 }, { lead: '{', word: 'du', trail: '}!', from: 8, to: 10 }]);
  assert.deepEqual(chunks(' , '), [{ lead: ',', word: '', trail: '', from: 2, to: 2 }]);
  assert.deepEqual(chunks(''), []);
});

test('n counts a repeated word and ignores capital letters', () => {
  assert.deepEqual(tokenize('Der Trainer hilft der Mannschaft, der Torwart nicht.').map((t) => t.n), [1, 1, 1, 2, 1, 3, 1, 1]);
});

test('only the words inside the gap are marked', () => {
  assert.deepEqual(tokenize('Ich gehe {zum Arzt}.').map((t) => t.gap), [false, false, true, true]);
  assert.deepEqual(tokenize('Ich gehe zum Arzt.').map((t) => t.gap), [false, false, false, false]);
  assert.deepEqual(tokenize('{Der} Laptop ist neu.')[0], { lead: '', word: 'Der', trail: '', n: 1, gap: true });
});

test('parseGap returns the plain text and the answer', () => {
  assert.deepEqual(parseGap('Ich brauche {einen} Laptop.'), { text: 'Ich brauche einen Laptop.', answer: 'einen', start: 12, end: 17 });
  assert.deepEqual(parseGap('Ich brauche einen Laptop.'), { text: 'Ich brauche einen Laptop.', answer: null, start: -1, end: -1 });
});

test('a gap that is not one pair of braces around whole words throws', () => {
  for (const de of ['Ich {habe', 'Ich habe}', '{Ich} {habe}', 'Ich {{habe}}', 'Ich {} habe', 'Ich brauche ein{en} Hund.', 'Ich { habe} Zeit.', 'Ich {–} habe']) {
    assert.throws(() => tokenize(de), /gap/, de);
  }
});

test('numbers and scores are recognised, words with digits are not', () => {
  for (const word of ['7', '2026', '9.15', '2:1', '1,5']) assert.equal(isNumber(word), true, word);
  for (const word of ['', 'zwei', '10-mal', 'A1', '2:']) assert.equal(isNumber(word), false, word);
});

test('plainWords drops punctuation and capitals, so two texts can be compared', () => {
  assert.equal(plainWords('Heute,  spielt die Mannschaft – zu Hause!'), 'heute spielt die mannschaft zu hause');
  assert.equal(plainWords('Es steht 2:1.'), 'es steht 2:1');
});

test('fillGap puts another form into the gap', () => {
  assert.equal(fillGap('Ich brauche {einen} Laptop.', 'ein'), 'Ich brauche ein Laptop.');
  assert.equal(fillGap('Ich brauche einen Laptop.', 'ein'), 'Ich brauche einen Laptop.');
});
