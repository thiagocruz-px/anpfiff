import assert from 'node:assert/strict';
import test from 'node:test';
import { findGloss, glossKey, lexiconForm, parseGloss } from '../site/js/gloss.js';
import { tokenize } from '../site/js/text.js';

const pack = { Datei: 'file | die Datei, -en', morgen: 'pack tomorrow', der: { rel: 'who | relative pronoun' } };
const core = {
  und: 'and',
  morgen: 'tomorrow',
  Morgen: 'morning | der Morgen, -',
  Sie: 'you | formal',
  sie: { 'nom-f': 'she', formal: 'you | formal' },
  der: { 'nom-m': 'the | masculine, nominative', 'dat-f': 'the | feminine, dative' },
  constructor: 'builder',
};
const token = (word, n = 1) => ({ lead: '', word, trail: '', n, gap: false });
const find = (word, g = {}, n = 1) => findGloss(token(word, n), g, [pack, core]);

test('parseGloss splits the meaning from the grammar note', () => {
  assert.deepEqual(parseGloss('file | die Datei, -en'), { meaning: 'file', note: 'die Datei, -en' });
  assert.deepEqual(parseGloss('and'), { meaning: 'and', note: '' });
});

test('the order is g, then the pack lexicon, then core', () => {
  assert.deepEqual(find('morgen', { morgen: 'in the morning' }), { meaning: 'in the morning', note: '' });
  assert.deepEqual(find('morgen'), { meaning: 'pack tomorrow', note: '' });
  assert.deepEqual(find('und'), { meaning: 'and', note: '' });
});

test('in each lexicon the exact form comes before the lower-case form', () => {
  assert.equal(find('Sie').meaning, 'you');
  assert.equal(find('Und').meaning, 'and');
  assert.equal(find('Morgen').meaning, 'pack tomorrow', 'the pack lower-case entry is before the core exact entry');
  assert.equal(findGloss(token('Morgen'), {}, [{}, core]).meaning, 'morning');
});

test('lexiconForm gives the form under which the lexicons hold a word', () => {
  assert.equal(lexiconForm('Und', [pack, core]), 'und', 'the first word of a sentence');
  assert.equal(lexiconForm('Datei', [pack, core]), 'Datei');
  assert.equal(lexiconForm('Morgen', [pack, core]), 'Morgen', 'a lexicon has the form as written');
  assert.equal(lexiconForm('Morgen', [pack]), 'morgen');
  assert.equal(lexiconForm('Laptop', [pack, core]), 'Laptop', 'no entry: as written');
  assert.equal(lexiconForm('ToString', [pack, core]), 'ToString', 'toString is no entry');
});

test('a word with no entry is missing, also when Object.prototype has that name', () => {
  assert.deepEqual(find('Laptop'), { error: 'missing' });
  assert.deepEqual(findGloss(token('toString'), {}, [pack, core]), { error: 'missing' });
  assert.equal(find('constructor').meaning, 'builder');
});

test('a form with several roles needs a pick', () => {
  assert.deepEqual(findGloss(token('der'), {}, [{}, core]), { error: 'unpicked', names: ['nom-m', 'dat-f'] });
  assert.deepEqual(find('der'), { error: 'unpicked', names: ['rel', 'nom-m', 'dat-f'] }, 'the variants of the pack and of core');
  assert.deepEqual(find('der', { der: '#dat-f' }), { meaning: 'the', note: 'feminine, dative' });
  assert.deepEqual(find('der', { der: '#rel' }), { meaning: 'who', note: 'relative pronoun' });
  assert.deepEqual(find('der', { der: '#gen-pl' }), { error: 'pick', name: 'gen-pl' });
});

test('a pick for a capitalised word can name a variant of the lower-case entry', () => {
  assert.equal(find('Sie', { Sie: '#nom-f' }).meaning, 'she');
  assert.equal(find('Der', { der: '#nom-m' }).note, 'masculine, nominative');
});

test('word@2 targets the second occurrence and wins over the bare word', () => {
  const tokens = tokenize('Der Trainer hilft der Mannschaft.');
  const g = { Der: '#nom-m', 'der@2': '#dat-f' };
  assert.equal(glossKey(tokens[0], g), 'Der');
  assert.equal(glossKey(tokens[3], g), 'der@2');
  assert.equal(glossKey(tokens[1], g), null);
  assert.equal(glossKey(tokens[0], { 'der@1': 'x', Der: 'y', der: 'z' }), 'der@1');
  assert.equal(findGloss(tokens[3], g, [{}, core]).note, 'feminine, dative');
});
