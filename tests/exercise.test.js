import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { accepted, sameWords } from '../site/js/answer.js';
import { loadContent } from '../site/js/content.js';
import { buildExercise, sentenceTokens } from '../site/js/exercise.js';
import { startProgress } from '../site/js/progress.js';
import { plainWords } from '../site/js/text.js';
import { content, ids, seeded } from './fixture.js';

const { settings } = startProgress();
const [gap, order, extra] = [ids('a1-gap'), ids('a1-order'), ids('a2x-extra')];
const build = (id, box, options = {}, random = seeded()) => buildExercise(content, { id, box, from: 'review', ...options.entry }, { ...settings, ...options.settings }, random);
/** A random source that leaves every list in its order. */
const keepOrder = () => 0.999;
const realContent = await loadContent((file) => JSON.parse(readFileSync(new URL(`../site/content/${file}`, import.meta.url), 'utf8')));

test('sentenceTokens gives every word its gloss and the word that a look-up counts under', () => {
  const tokens = sentenceTokens(content, content.topics[2].items[0]);
  assert.deepEqual(tokens.map((t) => [t.word, t.key, t.gloss?.meaning ?? null]), [['Heute', 'heute', 'today'], ['spielt', 'spielt', 'plays'], ['Anna', 'Anna', 'Anna'], ['1', null, null]]);
  const picked = sentenceTokens(content, content.topics[1].items[0])[2];
  assert.deepEqual(picked, { lead: '', word: 'den', trail: '', n: 1, gap: true, gloss: { meaning: 'the', note: 'masculine, accusative' }, key: 'den' });
});

test('a gap sentence: choose the form, type the form, then type the sentence', () => {
  const choose = build(gap[0], 1);
  assert.deepEqual([choose.type, choose.step, choose.id, choose.topic, choose.context], ['choose-form', 1, gap[0], 'a1-gap', 'daily']);
  assert.deepEqual([...choose.options].sort(), ['dem', 'den', 'der']);
  assert.deepEqual(choose.tokens.map((t) => t.word), ['Ich', 'sehe', '', 'Ball', '1']);
  assert.deepEqual(choose.tokens[2], { lead: '', word: '', trail: '', n: 0, gap: true, gloss: null, key: null }, 'the gap shows no form and has no gloss');
  assert.deepEqual([choose.tokens[1].gloss, choose.tokens[4].trail], [{ meaning: 'see', note: 'ich-form of sehen' }, '.']);

  const type = build(gap[0], 2);
  assert.deepEqual([type.type, type.step, type.cue], ['type-form', 2, 'the']);
  assert.deepEqual(type.tokens, choose.tokens);

  for (const box of [3, 4, 5]) {
    const sentence = build(gap[0], box);
    assert.deepEqual([sentence.type, sentence.step, sentence.en, sentence.showEnglish], ['type-sentence', 3, 'I see ball 1.', true], `box ${box}`);
    assert.equal('tokens' in sentence || 'cue' in sentence, false, 'step 3 shows no German before the answer');
  }
});

test('a word-order sentence: choose the sentence, put the tiles in order, then type the sentence', () => {
  const choose = build(order[0], 1);
  assert.deepEqual([choose.type, choose.step], ['choose-sentence', 1]);
  assert.deepEqual([...choose.options].sort(), ['Heute Anna spielt 1.', 'Heute spielt Anna 1.']);
  const tiles = build(order[0], 2);
  assert.deepEqual([tiles.type, tiles.step], ['tiles', 2]);
  assert.deepEqual(tiles.tiles.map((t) => t.word).sort(), ['1', 'Anna', 'heute', 'spielt'], 'no punctuation, and Heute has lost the capital that shows the first word');
  assert.deepEqual(tiles.tiles.find((t) => t.word === 'heute'), { word: 'heute', gloss: { meaning: 'today', note: '' }, key: 'heute' });
  assert.equal(build(order[0], 3).type, 'type-sentence');
});

test('a "recognise" topic stops at step 2 unless typing for the A2 extra topics is on', () => {
  assert.deepEqual([1, 2, 3, 5].map((box) => build(extra[0], box).type), ['choose-form', 'type-form', 'type-form', 'type-form']);
  assert.deepEqual([2, 3, 5].map((box) => build(extra[0], box, { settings: { typeExtra: true } }).type), ['type-form', 'type-sentence', 'type-sentence']);
});

test('the English is shown before the answer at step 3, and at the other steps only with the setting', () => {
  assert.deepEqual([1, 2, 3].map((box) => build(gap[0], box).showEnglish), [false, false, true]);
  assert.deepEqual([1, 2, 3].map((box) => build(order[0], box, { settings: { englishFirst: true } }).showEnglish), [true, true, true]);
});

test('"I guessed" has a meaning only when a correct answer moves the box', () => {
  assert.deepEqual([build(gap[0], 2).guess, build(gap[0], 2).repair], [true, false]);
  assert.deepEqual([build(gap[0], 2, { entry: { repair: true } }).guess, build(gap[0], 2, { entry: { repair: true } }).repair], [false, true]);
  assert.equal(build(gap[0], 2, { entry: { from: 'early' } }).guess, false);
});

test('the order of the options and of the tiles comes from the injected random source', () => {
  assert.deepEqual(build(gap[0], 1, {}, keepOrder).options, ['den', 'der', 'dem']);
  assert.deepEqual(build(gap[0], 1, {}, () => 0).options, ['der', 'dem', 'den']);
  assert.deepEqual(build(order[0], 1, {}, keepOrder).options, ['Heute spielt Anna 1.', 'Heute Anna spielt 1.']);
  assert.deepEqual(build(order[0], 1, {}, () => 0).options, ['Heute Anna spielt 1.', 'Heute spielt Anna 1.']);
  assert.deepEqual(build(order[0], 2, {}, seeded(5)).tiles, build(order[0], 2, {}, seeded(5)).tiles);
});

test('the tiles never start in a correct order, also not in the order of an alt sentence', () => {
  const words = (random) => build(order[0], 2, {}, random).tiles.map((t) => t.word);
  assert.deepEqual(words(keepOrder), ['spielt', 'Anna', '1', 'heute'], 'the random order was the correct one, so the first tile moved to the end');
  // With these numbers the random order is "Anna spielt heute 1", the alt sentence.
  const numbers = [0.9, 0, 0.9];
  assert.deepEqual(words(() => numbers.shift()), ['spielt', 'heute', '1', 'Anna']);

  let checked = 0;
  for (const topic of realContent.topics) {
    for (const item of topic.items.filter((i) => i.bad)) {
      for (const random of [keepOrder, () => 0, seeded(1), seeded(2), seeded(3)]) {
        const { tiles } = buildExercise(realContent, { id: item.id, box: 2, from: 'review' }, settings, random);
        const built = tiles.map((t) => t.word).join(' ');
        assert.equal(accepted(item).some((sentence) => sameWords(sentence, built)), false, `${item.id}: ${built}`);
        assert.deepEqual(tiles.map((t) => t.word.toLowerCase()).sort(), plainWords(item.de).split(' ').sort(), item.id);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 0, 'every word-order sentence of the content was checked, with 5 random sources each');
});

test('the first word of a sentence is a tile without its capital letter, unless the lexicon has it with one', () => {
  assert.deepEqual(build(order[17], 2).tiles.map((t) => t.word).sort(), ['Anna', 'Anna', 'heute', 'nicht', 'spielt', 'spielt'], 'Anna spielt. Heute spielt Anna nicht.');
});
