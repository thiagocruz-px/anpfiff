import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { duplicateKeys, validateContent } from '../tools/validate-content.mjs';

const reason = 'Three words here.';

/** A small valid content set: topic a1-x with 9 gap and 9 word-order sentences, topic a1-y not written. */
function fixture() {
  const topic = (id) => ({ id, title: 'Title', de: 'Titel', group: 'a1', mode: 'produce', pack: 'a1-1' });
  const items = [];
  for (let n = 1; n <= 6; n++) {
    for (const c of ['daily', 'it', 'fb']) {
      const k = items.length + 1; // a number needs no gloss and makes every sentence different
      const item = { id: `a1-x.${c}.0${n}`, t: 'a1-x', c, why: 'Eight words are the least that why needs.' };
      items.push(n % 2
        ? { ...item, de: `Ich sehe {den} Ball ${k}.`, en: 'I see the ball.', cue: 'the', opts: { der: reason, dem: reason }, g: { den: '#akk-m' } }
        : { ...item, de: `Heute spielt Anna ${k}.`, en: 'Anna plays today.', bad: { [`Heute Anna spielt ${k}.`]: reason } });
    }
  }
  return {
    'topics.json': [topic('a1-x'), topic('a1-y')],
    'lexicon/core.json': { ich: 'I', heute: 'today', den: { 'akk-m': 'the | masculine, accusative', 'dat-pl': 'the | plural, dative' }, Sie: 'you | formal', sie: { 'nom-f': 'she' }, weg: 'away' },
    'lexicon/a1-1.json': { sehe: 'see | ich-form of sehen', Ball: 'ball | der Ball, Bälle', spielt: 'plays', Anna: 'Anna' },
    'packs/a1-1.json': { pack: 'a1-1', cards: { 'a1-x': { rule: 'Ten words are the least that a rule may have.', contrast: 'Five words at the least.' } }, items },
  };
}

/** Validate the fixture after `change(files, items, pack)` has broken one thing in it. */
function validate(change = () => {}, options) {
  const files = fixture();
  change(files, files['packs/a1-1.json'].items, files['packs/a1-1.json']);
  return validateContent(async (file) => {
    if (!Object.hasOwn(files, file)) throw new Error('no such file');
    return typeof files[file] === 'string' ? files[file] : JSON.stringify(files[file]);
  }, options);
}

test('the fixture is valid and counts one topic as not written yet', async () => {
  assert.deepEqual(await validate(), { errors: [], written: 1, notWritten: 1 });
});

test('--complete fails on a topic that is not written yet', async () => {
  assert.deepEqual((await validate(undefined, { complete: true })).errors, ['packs/a1-1.json: a1-y: not written yet']);
});

test('duplicateKeys finds a key that is used twice in one object', () => {
  assert.deepEqual(duplicateKeys('{"a": {"x": 1, "y": {"x": 2}}, "b": ["a", {"a": "}{"}], "a": 3, "y": {"z": 1, "z": 2}}'), ['a', 'z']);
});

// Each case breaks one rule: [what, change, the error it must give].
const cases = [
  ['a file is missing', (f) => delete f['lexicon/a1-1.json'], /^lexicon\/a1-1\.json: cannot be read/],
  ['a file is not JSON', (f) => (f['packs/a1-1.json'] = '{'), /^packs\/a1-1\.json: not valid JSON/],
  ['a key is used twice', (f) => (f['lexicon/a1-1.json'] = '{"Ball": "ball", "sehe": "see", "spielt": "plays", "Anna": "Anna", "Ball": "ball"}'), /the key "Ball" is used twice/],
  ['topics.json is not a list', (f) => (f['topics.json'] = {}), /topics\.json: must be a non-empty list/],
  ['a topic has another field', (f) => (f['topics.json'][1].extra = 'x'), /a1-y: must have the text fields id, title, de, group, mode, pack in this order/],
  ['a topic id is used twice', (f) => (f['topics.json'][1].id = 'a1-x'), /topics\.json: a1-x: the id is used twice/],
  ['a topic id does not start with its group', (f) => (f['topics.json'][1].id = 'b1-y'), /b1-y: the id must be lower case with hyphens and start with a1-/],
  ['a topic has an unknown group', (f) => (f['topics.json'][1].group = 'b1'), /group must be a1, a2 or a2x/],
  ['a topic has an unknown mode', (f) => (f['topics.json'][1].mode = 'read'), /mode must be produce or recognise/],
  ['a pack name is not a plain name', (f) => (f['topics.json'][1].pack = '../a1-1'), /pack must look like a1-2/],
  ['a lexicon is not an object', (f) => (f['lexicon/core.json'] = []), /lexicon\/core\.json: must be an object/],
  ['a lexicon key is not one word', (f) => (f['lexicon/a1-1.json']['zu Hause'] = 'at home'), /"zu Hause": the key must be one word/],
  ['a gloss has two bars', (f) => (f['lexicon/a1-1.json'].Ball = 'ball | der Ball | Bälle'), /"Ball": must be "meaning" or "meaning \| note"/],
  ['a lexicon value is null', (f) => (f['lexicon/a1-1.json'].Ball = null), /lexicon\/a1-1\.json: "Ball": must be/],
  ['a variant object is empty', (f) => (f['lexicon/core.json'].den = {}), /"den": must be/],
  ['a pack file has another pack name', (f, items, pack) => (pack.pack = 'a1-9'), /packs\/a1-1\.json: must be \{"pack": "a1-1", "cards": \{…\}, "items": \[…\]\}/],
  ['a sentence is not an object', (f, items) => items.push('x'), /every sentence must be an object/],
  ['a card belongs to no topic of the pack', (f, items, pack) => (pack.cards['a1-q'] = pack.cards['a1-x']), /a1-q: the card is for no topic of this pack/],
  ['a card has another field', (f, items, pack) => (pack.cards['a1-x'].tip = 'x'), /a1-x: a card has rule and contrast, and optionally table and watch/],
  ['a rule is too short', (f, items, pack) => (pack.cards['a1-x'].rule = 'Too short.'), /a1-x: rule must have 10 to 70 words/],
  ['a card has no contrast', (f, items, pack) => delete pack.cards['a1-x'].contrast, /a1-x: contrast must have 5 to 40 words/],
  ['a table has rows of different length', (f, items, pack) => (pack.cards['a1-x'].table = [['a', 'b'], ['c']]), /a1-x: table must have 2 to 10 rows of 2 to 6 text cells/],
  ['a watch line has no arrow', (f, items, pack) => (pack.cards['a1-x'].watch = ['✗ Ich habe ein Hund.']), /a1-x: watch must have 1 to 4 lines like "✗ wrong → right"/],
  ['a sentence has another field', (f, items) => (items[0].note = 'x'), /a1-x\.daily\.01: unknown field note/],
  ['t is no topic of the pack', (f, items) => (items[0].t = 'a1-q'), /t must be a topic of pack a1-1/],
  ['c is no context', (f, items) => (items[0].c = 'work'), /c must be daily, it or fb/],
  ['an id does not follow from t and c', (f, items) => (items[0].id = 'a1-x.daily.1'), /a1-x\.daily\.1: the id must be a1-x\.daily\. and two digits/],
  ['a sentence id is used twice', (f, items) => (items[3].id = items[0].id), /a1-x\.daily\.01: the id is used twice/],
  ['en is missing', (f, items) => delete items[0].en, /en must be text without extra spaces/],
  ['de has a double space', (f, items) => (items[0].de = 'Ich  sehe {den} Ball 1.'), /de must be text without extra spaces/],
  ['why is too short', (f, items) => (items[0].why = 'Too short.'), /why must have 8 to 40 words/],
  ['a sentence has opts and bad', (f, items) => (items[0].bad = { x: reason }), /needs opts or bad, and not both/],
  ['a sentence has neither opts nor bad', (f, items) => delete items[3].bad, /needs opts or bad, and not both/],
  ['a gap sentence has no gap', (f, items) => (items[0].de = 'Ich sehe den Ball 1.'), /de needs one \{gap\} because the sentence has opts/],
  ['a word-order sentence has a gap', (f, items) => (items[3].de = 'Heute {spielt} Anna 4.'), /de must have no \{gap\} because the sentence has bad/],
  ['a gap holds part of a word', (f, items) => (items[0].de = 'Ich sehe d{en} Ball 1.'), /de: the gap must hold whole words/],
  ['opts has one entry', (f, items) => delete items[0].opts.dem, /opts must have 2 to 3 entries/],
  ['bad has three entries', (f, items) => Object.assign(items[3].bad, { 'Anna heute spielt 4.': reason, 'Spielt heute Anna 4.': reason }), /bad must have 1 to 2 entries/],
  ['an option equals the answer', (f, items) => (items[0].opts = { Den: reason, dem: reason }), /opts: "Den" gives the correct sentence or the same as another entry/],
  ['a wrong sentence equals the correct one', (f, items) => (items[3].bad = { 'heute spielt Anna 4!': reason }), /bad: "heute spielt Anna 4!" gives the correct sentence/],
  ['an option has a brace', (f, items) => (items[0].opts = { '{der}': reason, dem: reason }), /opts: "\{der\}" must be text without extra spaces or braces/],
  ['a reason is too short', (f, items) => (items[0].opts.der = 'No.'), /the reason for "der" must have 3 to 25 words/],
  ['a gap sentence has no cue', (f, items) => delete items[0].cue, /cue must have 1 to 5 words/],
  ['the cue shows the answer', (f, items) => (items[0].cue = 'den (m.)'), /the cue must not contain the answer/],
  ['a word-order sentence has a cue', (f, items) => (items[3].cue = 'x'), /cue is for gap sentences only/],
  ['alt repeats the sentence', (f, items) => (items[3].alt = ['Heute spielt Anna 4!']), /alt must be a list of other sentences/],
  ['alt is an empty list', (f, items) => (items[3].alt = []), /alt must be a list of other sentences/],
  ['alt lists a wrong sentence as correct', (f, items) => (items[3].alt = ['Heute Anna spielt 4.']), /bad: "Heute Anna spielt 4\." is listed in alt as correct/],
  ['alt lists a wrong option as correct', (f, items) => (items[0].alt = ['Ich sehe der Ball 1.']), /opts: "der" is listed in alt as correct/],
  ['two sentences have the same German text', (f, items) => (items[6].de = 'Ich sehe {den} Ball 1!'), /a1-x\.daily\.03: same German text as a1-x\.daily\.01/],
  ['a word has no gloss', (f, items) => (items[0].de = 'Ich sehe {den} Hund 1.'), /a1-x\.daily\.01: no gloss for "Hund"/],
  ['a form with several roles has no pick', (f, items) => delete items[0].g, /"den" has several roles: pick one in g with #akk-m or #dat-pl/],
  ['a pick names no variant', (f, items) => (items[0].g = { den: '#nom-m' }), /g picks #nom-m for "den", which is not one of its variants/],
  ['a key of g matches no word', (f, items) => (items[0].g.Tor = 'goal'), /g: "Tor" matches no word of the sentence/],
  ['a key of g names an occurrence that is not there', (f, items) => (items[0].g = { 'den@2': '#akk-m' }), /g: "den@2" matches no word/],
  ['a value of g is not text', (f, items) => (items[0].g = { den: 5 }), /g must map a word or word@2 to a gloss or a #pick/],
  ['g is null', (f, items) => (items[3].g = null), /g must map a word or word@2 to a gloss or a #pick/],
  ['the first word has a capitalised and a lower-case entry', (f, items) => (items[3].de = 'Sie spielt Anna 4.'), /"Sie" starts a sentence and the lexicon has "Sie" and "sie": say in g which one it is/],
  ['a capitalised word inside a sentence has only a lower-case entry', (f, items) => (items[3].de = 'Heute spielt Anna Weg 4.'), /"Weg" has a capital letter, but only "weg" has a gloss/],
  ['a topic has sentences but no card', (f, items, pack) => delete pack.cards['a1-x'], /a1-x: has sentences but no card/],
  ['a topic has 17 sentences', (f, items) => items.pop(), /a1-x: has 17 sentences, needs at least 18/],
  ['a context has 5 sentences', (f, items) => Object.assign(items[17], { c: 'daily', id: 'a1-x.daily.07' }), /a1-x: has 5 fb sentences, needs at least 6/],
  ['the first 6 sentences are not 2 per context', (f, items) => ([items[0], items[17]] = [items[17], items[0]]), /a1-x: the first 6 sentences must be 2 per context/],
  ['a topic has a card but no sentences', (f, items, pack) => (pack.cards['a1-y'] = pack.cards['a1-x']), /a1-y: has 0 sentences, needs at least 18/],
];

for (const [what, change, expected] of cases) {
  test(`fails when ${what}`, async () => {
    const { errors } = await validate(change);
    assert.ok(errors.some((error) => expected.test(error)), `expected ${expected}, got:\n${errors.join('\n') || '(no error)'}`);
  });
}

test('a pick or a capitalised entry settles the two rules about capital letters', async () => {
  const fixed = await validate((f, items) => {
    items[3].de = 'Sie spielt Anna 4.';
    items[3].g = { Sie: '#nom-f' };
    items[4].de = 'Heute spielt Anna Weg 5.';
    f['lexicon/a1-1.json'].Weg = 'way | der Weg, -e';
    items[5].de = 'Heute spielt Anna 6. Sie spielt weg.';
    items[5].g = { Sie: 'she' };
  });
  assert.deepEqual(fixed.errors, []);
});

const cli = fileURLToPath(new URL('../tools/validate-content.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('the tool passes on the real content and prints how many topics are not written yet', async () => {
  // The counts come from the check itself, so this test holds for any number of written topics.
  const { written, notWritten } = await validateContent((file) => readFile(new URL(`../site/content/${file}`, import.meta.url), 'utf8'));
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes(`${written} topics are written; ${notWritten} topics are not written yet.`), result.stdout);
  assert.equal(run(fileURLToPath(new URL('../site/content', import.meta.url))).status, 0, 'with the directory as argument');
});

/** The fixture as files in a new directory, for the command-line tool. The caller removes the directory. */
function fixtureDir() {
  const dir = mkdtempSync(path.join(tmpdir(), 'deutsch-content-'));
  for (const [file, value] of Object.entries(fixture())) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), JSON.stringify(value));
  }
  return dir;
}

test('the tool fails with --complete, on a directory without content and on an unknown option', (t) => {
  const dir = fixtureDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const plain = run(dir);
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /1 topics are written; 1 topics are not written yet\./);
  const complete = run(dir, '--complete');
  assert.equal(complete.status, 1);
  assert.match(complete.stderr, /a1-y: not written yet/);
  const missing = run(fileURLToPath(new URL('.', import.meta.url)));
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /topics\.json: cannot be read/);
  assert.equal(run('--compleet').status, 2);
});
