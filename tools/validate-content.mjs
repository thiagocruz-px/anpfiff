#!/usr/bin/env node
// Checks the content files against the content contract of the design.
// Usage: node tools/validate-content.mjs [content directory] [--complete]
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lexiconsFor, loadContent } from '../site/js/content.js';
import { findGloss, glossKey } from '../site/js/gloss.js';
import { fillGap, isNumber, parseGap, plainWords, tokenize } from '../site/js/text.js';

/** The limits that the checks enforce. docs/content-authoring.md lists the same numbers. */
const LIMITS = {
  why: [8, 40], reason: [3, 25], rule: [10, 70], contrast: [5, 40], cue: [1, 5],
  opts: [2, 3], bad: [1, 2], watch: [1, 4], rows: [2, 10], cols: [2, 6],
  sentences: 18, perContext: 6, intro: 6,
};
const CONTEXTS = ['daily', 'it', 'fb'];
const GROUPS = ['a1', 'a2', 'a2x'];
const MODES = ['produce', 'recognise'];
const TOPIC_KEYS = 'id, title, de, group, mode, pack';
const ITEM_KEYS = ['id', 't', 'c', 'de', 'en', 'cue', 'opts', 'bad', 'why', 'alt', 'g'];
const CARD_KEYS = ['rule', 'table', 'contrast', 'watch'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** A string that is not empty, with single spaces inside and none at its ends. */
const isText = (v) => typeof v === 'string' && v !== '' && v === v.trim().split(/\s+/).join(' ');
const within = (n, [min, max]) => n >= min && n <= max;
const span = (limit) => limit.join(' to ');
const hasWords = (v, limit) => isText(v) && within(v.split(' ').length, limit);
/** "meaning" or "meaning | grammar note". */
const isGloss = (v) => isText(v) && !v.startsWith('#') && v.split('|').length <= 2 && v.split('|').every((part) => part.trim() !== '');
/** One word as the tokeniser sees it, and not a number. */
const isWord = (v) => isText(v) && !/[ {}]/.test(v) && tokenize(v)[0].word === v && !isNumber(v);

/** The keys that are used twice in one object of a JSON text. JSON.parse keeps only the last one without a word. */
export function duplicateKeys(text) {
  const twice = [];
  const open = [];
  const token = /"(?:[^"\\]|\\.)*"|[{}[\]]/g;
  for (let m = token.exec(text); m; m = token.exec(text)) {
    if (m[0] === '{') open.push(new Set());
    else if (m[0] === '[') open.push(null);
    else if (m[0] === '}' || m[0] === ']') open.pop();
    else if (open.at(-1) && /^\s*:/.test(text.slice(token.lastIndex))) {
      const key = JSON.parse(m[0]);
      if (open.at(-1).has(key)) twice.push(key);
      open.at(-1).add(key);
    }
  }
  return twice;
}

/**
 * Check all content. `readText(file)` returns the text of a file of the content directory.
 * Returns { errors, written, notWritten }: one line per problem and the two topic counts.
 * A topic with no card and no sentences is not written yet; that is an error only with `complete`.
 */
export async function validateContent(readText, { complete = false } = {}) {
  const errors = [];
  const files = new Map();
  const read = async (file) => {
    let text;
    try {
      text = await readText(file);
    } catch {
      errors.push(`${file}: cannot be read`);
      return null;
    }
    try {
      files.set(file, JSON.parse(text));
    } catch (e) {
      errors.push(`${file}: not valid JSON (${e.message})`);
      return null;
    }
    for (const key of duplicateKeys(text)) errors.push(`${file}: the key "${key}" is used twice in one object`);
    return files.get(file);
  };

  // Topics. The pack names become file names, so nothing else is read while a topic is wrong.
  const topicList = await read('topics.json');
  if (topicList === null) return { errors, written: 0, notWritten: 0 };
  if (!Array.isArray(topicList) || topicList.length === 0) errors.push('topics.json: must be a non-empty list of topics');
  const byId = new Map();
  for (const [i, topic] of (Array.isArray(topicList) ? topicList : []).entries()) {
    const fail = (message) => errors.push(`topics.json: ${isObject(topic) && isText(topic.id) ? topic.id : `topic ${i + 1}`}: ${message}`);
    if (!isObject(topic) || Object.keys(topic).join(', ') !== TOPIC_KEYS || !Object.values(topic).every(isText)) {
      fail(`must have the text fields ${TOPIC_KEYS} in this order`);
      continue;
    }
    if (!GROUPS.includes(topic.group)) fail('group must be a1, a2 or a2x');
    if (!/^[a-z0-9]+(-[a-z0-9]+)+$/.test(topic.id) || !topic.id.startsWith(`${topic.group}-`)) fail(`the id must be lower case with hyphens and start with ${topic.group}-`);
    if (!MODES.includes(topic.mode)) fail('mode must be produce or recognise');
    if (!/^[a-z0-9]+-[0-9]+$/.test(topic.pack)) fail('pack must look like a1-2');
    if (byId.has(topic.id)) fail('the id is used twice');
    byId.set(topic.id, topic);
  }
  if (errors.length > 0) return { errors, written: 0, notWritten: 0 };

  // Lexicons and packs. A file or an entry that cannot be used is left out, so that the rest is still checked.
  const readLexicon = async (file) => {
    const lexicon = await read(file);
    if (!isObject(lexicon)) {
      if (lexicon !== null) errors.push(`${file}: must be an object of words`);
      return files.set(file, {});
    }
    for (const [key, value] of Object.entries(lexicon)) {
      if (!isWord(key)) errors.push(`${file}: "${key}": the key must be one word`);
      const glosses = isObject(value) ? Object.entries(value) : [['variant', value]];
      if (glosses.length === 0 || !glosses.every(([name, gloss]) => /^[a-z0-9-]+$/.test(name) && isGloss(gloss))) {
        errors.push(`${file}: "${key}": must be "meaning" or "meaning | note", or an object of these with names such as dat-f`);
        delete lexicon[key];
      }
    }
  };
  await readLexicon('lexicon/core.json');
  const packNames = [...new Set(topicList.map((topic) => topic.pack))];
  for (const name of packNames) {
    const file = `packs/${name}.json`;
    await readLexicon(`lexicon/${name}.json`);
    const pack = await read(file);
    if (isObject(pack) && Object.keys(pack).join() === 'pack,cards,items' && pack.pack === name && isObject(pack.cards) && Array.isArray(pack.items)) {
      if (!pack.items.every(isObject)) errors.push(`${file}: every sentence must be an object`);
      files.set(file, { ...pack, items: pack.items.filter(isObject) });
    } else {
      if (pack !== null) errors.push(`${file}: must be {"pack": "${name}", "cards": {…}, "items": […]}`);
      files.set(file, { pack: name, cards: {}, items: [] });
    }
  }
  const content = await loadContent((file) => files.get(file));

  const checkCard = (fail, card) => {
    if (!isObject(card) || Object.keys(card).some((key) => !CARD_KEYS.includes(key))) return fail('a card has rule and contrast, and optionally table and watch');
    for (const field of ['rule', 'contrast']) {
      if (!hasWords(card[field], LIMITS[field])) fail(`${field} must have ${span(LIMITS[field])} words`);
    }
    const isRow = (row) => Array.isArray(row) && within(row.length, LIMITS.cols) && row.length === card.table[0].length && row.every((cell) => cell === '' || isText(cell));
    if ('table' in card && !(Array.isArray(card.table) && within(card.table.length, LIMITS.rows) && card.table.every(isRow))) {
      fail(`table must have ${span(LIMITS.rows)} rows of ${span(LIMITS.cols)} text cells, all rows the same length`);
    }
    if ('watch' in card && !(Array.isArray(card.watch) && within(card.watch.length, LIMITS.watch) && card.watch.every((line) => isText(line) && /^✗ .+ → .+$/.test(line)))) {
      fail(`watch must have ${span(LIMITS.watch)} lines like "✗ wrong → right"`);
    }
  };

  const itemIds = new Set();
  const germanTexts = new Map();
  const checkItem = (fail, item, packName) => {
    const unknown = Object.keys(item).filter((key) => !ITEM_KEYS.includes(key));
    if (unknown.length > 0) fail(`unknown field ${unknown.join(', ')}`);
    if (byId.get(item.t)?.pack !== packName) fail(`t must be a topic of pack ${packName}`);
    if (!CONTEXTS.includes(item.c)) fail('c must be daily, it or fb');
    if (!isText(item.id) || !item.id.startsWith(`${item.t}.${item.c}.`) || !/^\.\d\d$/.test(item.id.slice(`${item.t}.${item.c}`.length))) {
      fail(`the id must be ${item.t}.${item.c}. and two digits`);
    } else if (itemIds.has(item.id)) fail('the id is used twice');
    itemIds.add(item.id);
    for (const field of ['de', 'en']) {
      if (!isText(item[field])) fail(`${field} must be text without extra spaces`);
    }
    if (!hasWords(item.why, LIMITS.why)) fail(`why must have ${span(LIMITS.why)} words`);
    const kind = 'opts' in item ? 'opts' : 'bad';
    if ('opts' in item === 'bad' in item) return fail('needs opts or bad, and not both');
    if (!isText(item.de)) return;
    let tokens;
    try {
      tokens = tokenize(item.de);
    } catch (e) {
      return fail(`de: ${e.message}`);
    }
    const { text, answer } = parseGap(item.de);
    if (kind === 'opts' && answer === null) return fail('de needs one {gap} because the sentence has opts');
    if (kind === 'bad' && answer !== null) return fail('de must have no {gap} because the sentence has bad');
    const correct = plainWords(text);
    if (germanTexts.has(correct)) fail(`same German text as ${germanTexts.get(correct)}`);
    else germanTexts.set(correct, item.id);

    // alt: other correct sentences. opts and bad: wrong fills and wrong sentences, each with a reason.
    const alts = new Set();
    const altList = Array.isArray(item.alt) && item.alt.length > 0 ? item.alt : [null];
    for (const alt of 'alt' in item ? altList : []) {
      const plain = isText(alt) && !/[{}]/.test(alt) ? plainWords(alt) : correct;
      if (plain === correct || alts.has(plain)) fail('alt must be a list of other sentences that are also correct, without braces');
      alts.add(plain);
    }
    const wrong = isObject(item[kind]) ? Object.entries(item[kind]) : [];
    if (!within(wrong.length, LIMITS[kind])) fail(`${kind} must have ${span(LIMITS[kind])} entries, each with a reason`);
    const sentences = new Set([correct]);
    for (const [entry, reason] of wrong) {
      const plain = isText(entry) && !/[{}]/.test(entry) ? plainWords(kind === 'opts' ? fillGap(item.de, entry) : entry) : null;
      if (plain === null) fail(`${kind}: "${entry}" must be text without extra spaces or braces`);
      else if (sentences.has(plain)) fail(`${kind}: "${entry}" gives the correct sentence or the same as another entry`);
      else if (alts.has(plain)) fail(`${kind}: "${entry}" is listed in alt as correct`);
      sentences.add(plain);
      if (!hasWords(reason, LIMITS.reason)) fail(`the reason for "${entry}" must have ${span(LIMITS.reason)} words`);
    }
    if (kind === 'bad' && 'cue' in item) fail('cue is for gap sentences only');
    if (kind === 'opts' && !hasWords(item.cue, LIMITS.cue)) fail(`cue must have ${span(LIMITS.cue)} words`);
    else if (kind === 'opts' && ` ${plainWords(item.cue)} `.includes(` ${plainWords(answer)} `)) fail('the cue must not contain the answer');

    // Glosses: every word needs one, and a capital letter must not lead to the wrong entry.
    const g = 'g' in item ? item.g : {};
    if (!isObject(g) || !Object.entries(g).every(([key, value]) => isWord(key.replace(/@[1-9]\d*$/, '')) && (isGloss(value) || /^#[a-z0-9-]+$/.test(value)))) {
      return fail('g must map a word or word@2 to a gloss or a #pick');
    }
    const lexicons = lexiconsFor(content, packName);
    const hasEntry = (form) => lexicons.some((lexicon) => Object.hasOwn(lexicon, form));
    const usedKeys = new Set();
    let atStart = true;
    for (const token of tokens) {
      const starts = atStart || /["'„“‚‘»«]/.test(token.lead);
      atStart = /[.!?:]/.test(token.word ? token.trail : token.lead) || (token.word === '' && atStart);
      if (token.word === '' || isNumber(token.word)) continue;
      const { word } = token;
      const lower = word.toLowerCase();
      const key = glossKey(token, g);
      usedKeys.add(key);
      const gloss = findGloss(token, g, lexicons);
      if (gloss.error === 'missing') fail(`no gloss for "${word}"`);
      else if (gloss.error === 'unpicked') fail(`"${word}" has several roles: pick one in g with #${gloss.names.join(' or #')}`);
      else if (gloss.error === 'pick') fail(`g picks #${gloss.name} for "${word}", which is not one of its variants`);
      else if (key === null && word !== lower && hasEntry(lower)) {
        if (starts && hasEntry(word)) fail(`"${word}" starts a sentence and the lexicon has "${word}" and "${lower}": say in g which one it is`);
        if (!starts && !hasEntry(word)) fail(`"${word}" has a capital letter, but only "${lower}" has a gloss: add "${word}" to the lexicon or to g`);
      }
    }
    for (const key of Object.keys(g)) {
      if (!usedKeys.has(key)) fail(`g: "${key}" matches no word of the sentence`);
    }
  };

  for (const name of packNames) {
    const file = `packs/${name}.json`;
    const pack = files.get(file);
    for (const [id, card] of Object.entries(pack.cards)) {
      const fail = (message) => errors.push(`${file}: ${id}: ${message}`);
      if (byId.get(id)?.pack !== name) fail('the card is for no topic of this pack');
      checkCard(fail, card);
    }
    for (const item of pack.items) {
      checkItem((message) => errors.push(`${file}: ${isText(item.id) ? item.id : 'a sentence without id'}: ${message}`), item, name);
    }
  }

  // Topics: complete or not written yet, nothing in between.
  let written = 0;
  for (const topic of content.topics) {
    const fail = (message) => errors.push(`packs/${topic.pack}.json: ${topic.id}: ${message}`);
    if (!topic.written) {
      if (complete) fail('not written yet');
      continue;
    }
    written += 1;
    const count = (items, c) => items.filter((item) => item.c === c).length;
    if (topic.card === null) fail('has sentences but no card');
    if (topic.items.length < LIMITS.sentences) fail(`has ${topic.items.length} sentences, needs at least ${LIMITS.sentences}`);
    for (const c of CONTEXTS) {
      if (count(topic.items, c) < LIMITS.perContext) fail(`has ${count(topic.items, c)} ${c} sentences, needs at least ${LIMITS.perContext}`);
    }
    const intro = topic.items.slice(0, LIMITS.intro);
    if (intro.length === LIMITS.intro && CONTEXTS.some((c) => count(intro, c) !== LIMITS.intro / CONTEXTS.length)) {
      fail(`the first ${LIMITS.intro} sentences must be ${LIMITS.intro / CONTEXTS.length} per context`);
    }
  }
  return { errors, written, notWritten: content.topics.length - written };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const options = args.filter((arg) => arg.startsWith('--'));
  const dirs = args.filter((arg) => !arg.startsWith('--'));
  if (options.some((option) => option !== '--complete') || dirs.length > 1) {
    console.error('Usage: node tools/validate-content.mjs [content directory] [--complete]');
    process.exit(2);
  }
  const dir = path.resolve(dirs[0] ?? fileURLToPath(new URL('../site/content', import.meta.url)));
  const { errors, written, notWritten } = await validateContent((file) => readFile(path.join(dir, file), 'utf8'), { complete: options.length > 0 });
  for (const error of errors) console.error(error);
  console.log(`${written} topics are written; ${notWritten} topics are not written yet.`);
  if (errors.length > 0) {
    console.error(`${errors.length} problems in ${dir}`);
    process.exitCode = 1;
  } else {
    console.log('The content is valid.');
  }
}
