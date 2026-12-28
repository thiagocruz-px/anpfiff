import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { findSentence, lexiconsFor, loadContent } from '../site/js/content.js';

const repo = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const real = (file) => JSON.parse(repo(`site/content/${file}`));

test('loadContent joins topics, cards, sentences and lexicons', async () => {
  const topic = (id, pack) => ({ id, title: id, de: id, group: 'a1', mode: 'produce', pack });
  const files = {
    'topics.json': [topic('a1-x', 'a1-1'), topic('a1-y', 'a1-1'), topic('a1-z', 'a1-2')],
    'lexicon/core.json': { und: 'and' },
    'lexicon/a1-1.json': { Hund: 'dog' },
    'lexicon/a1-2.json': {},
    'packs/a1-1.json': { pack: 'a1-1', cards: { 'a1-x': { rule: 'r' } }, items: [{ id: 'a1-x.it.01', t: 'a1-x' }, { id: 'a1-y.it.01', t: 'a1-y' }, { id: 'a1-x.fb.01', t: 'a1-x' }] },
    'packs/a1-2.json': { pack: 'a1-2', cards: {}, items: [] },
  };
  const asked = [];
  const content = await loadContent(async (file) => (asked.push(file), files[file]));
  assert.deepEqual(asked.sort(), Object.keys(files).sort(), 'each file is read once');
  const [x, y, z] = content.topics;
  assert.deepEqual(x, { ...files['topics.json'][0], card: { rule: 'r' }, items: [{ id: 'a1-x.it.01', t: 'a1-x' }, { id: 'a1-x.fb.01', t: 'a1-x' }], written: true });
  assert.deepEqual([y.card, y.items.length, y.written], [null, 1, true], 'a sentence without a card still counts as started');
  assert.deepEqual([z.card, z.items, z.written], [null, [], false], 'no card and no sentences: not written yet');
  assert.deepEqual(lexiconsFor(content, 'a1-1'), [{ Hund: 'dog' }, { und: 'and' }]);
  assert.deepEqual(findSentence(content, 'a1-x.fb.01'), { item: { id: 'a1-x.fb.01', t: 'a1-x' }, topic: x });
  assert.equal(findSentence(content, 'a1-y.it.01').topic, y);
  for (const id of ['a1-z.it.01', 'toString', '']) assert.equal(findSentence(content, id), null, id);
});

test('topics.json holds the 80 topics of the design table, in order', () => {
  const rows = [...repo('docs/superpowers/specs/2026-12-28-deutsch-grammar-design.md').matchAll(/^\| \d+ \| (\S+) \| (.+) \| (\S+) \|\r?$/gm)];
  const topics = real('topics.json');
  assert.equal(rows.length, 80);
  assert.deepEqual(topics.map((t) => [t.id, t.title, t.pack]), rows.map((r) => [r[1], r[2], r[3]]));
  for (const t of topics) {
    assert.deepEqual(Object.keys(t), ['id', 'title', 'de', 'group', 'mode', 'pack'], t.id);
    assert.equal(t.group, t.id.split('-')[0], t.id);
    assert.equal(t.mode, t.group === 'a2x' ? 'recognise' : 'produce', t.id);
    assert.ok(t.de.trim(), t.id);
  }
});

test('core.json has 300 to 400 entries, one per line', () => {
  const entries = Object.keys(real('lexicon/core.json')).length;
  assert.ok(entries >= 300 && entries <= 400, `${entries} entries`);
  assert.equal(repo('site/content/lexicon/core.json').trim().split(/\r?\n/).length, entries + 2);
});

test('the real content loads: a topic has a card and sentences of its own, or neither', async () => {
  const content = await loadContent(real);
  assert.ok(content.topics.some((t) => t.written), 'at least one topic is written');
  for (const t of content.topics) {
    assert.equal(t.card !== null && t.items.length > 0, t.written, `${t.id}: a card and sentences, or neither`);
    assert.ok(t.items.every((s) => s.t === t.id), `${t.id}: only its own sentences`);
  }
  const packs = [...new Set(content.topics.map((t) => t.pack))];
  const sentences = content.topics.flatMap((t) => t.items);
  assert.equal(sentences.length, packs.reduce((n, pack) => n + real(`packs/${pack}.json`).items.length, 0), 'every sentence of the pack files is in one topic');
  assert.ok(sentences.some((s) => s.opts && !s.bad), 'there are gap sentences');
  assert.ok(sentences.some((s) => s.bad && !s.opts), 'there are word-order sentences');
  assert.deepEqual(Object.keys(content.lexicons).sort(), ['a1-1', 'a1-2', 'a1-3', 'a1-4', 'a2-1', 'a2-2', 'a2x-1', 'a2x-2']);
});
