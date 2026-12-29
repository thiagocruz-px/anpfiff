// The page: four views on top of the logic modules. It holds no learning rule of its own.
import { acceptAnswer, checkAnswer, retypeOk } from '../answer.js';
import { loadContent } from '../content.js';
import { today } from '../days.js';
import { buildExercise } from '../exercise.js';
import { feedback } from '../feedback.js';
import { countLookup, frequentWords } from '../lookups.js';
import {
  changeSettings, exportProgress, importProgress, LIMITS, loadProgress, loadSessions, resetProgress, saveProgress, saveSessions,
} from '../progress.js';
import {
  buildMoreRound, buildSession, buildTopicRound, finishSession, nextEntry, record, restoreSessions, sessionCount, summary, topicState,
} from '../session.js';
import { doneToday } from '../streak.js';
import { button, count, de, h } from './dom.js';
import { closeCard, lookupTarget, quietFocus, setupCard } from './hover.js';

const CONTEXT = { daily: 'Daily life', it: 'IT', fb: 'Football' };
const LEVEL = { a1: 'A1', a2: 'A2', a2x: 'A2 extra' };
const GROUPS = [['a1', 'A1'], ['a2', 'A2 core'], ['a2x', 'A2 extra']];
const PROMPT = {
  'choose-form': 'Choose the missing form.',
  'type-form': 'Type the missing form.',
  'choose-sentence': 'Choose the correct sentence.',
  tiles: 'Put the words in order.',
  'type-sentence': 'Write this in German.',
};

const app = document.getElementById('app');
let store;
let content;
let progress;
let sessions; // { day, daily, round }: the sessions that are open
let day = null;
let banner = null; // a message above the view
let keys = null; // the keyboard handler of what is on the screen

const random = Math.random;
const topicOf = (id) => content.topics.find((topic) => topic.id === id);
const isControl = (el) => el instanceof Element && el.closest('button, a, input, select, textarea') !== null;
const primary = { class: 'btn primary' };

/** localStorage, or a store in memory when the browser refuses it. */
function openStore() {
  try {
    window.localStorage.setItem('anpfiff.check', '1');
    window.localStorage.removeItem('anpfiff.check');
    return window.localStorage;
  } catch {
    const kept = new Map();
    banner = 'This browser does not let the page save your progress. It is lost when you close the page.';
    return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  }
}

function persist() {
  saveProgress(store, progress);
  saveSessions(store, sessions);
}

/** On a new day the sessions of the day before are dropped. */
function newDay() {
  const now = today(() => Date.now());
  if (now === day) return;
  day = now;
  sessions = restoreSessions(loadSessions(store), content, day);
}

function show(...children) {
  const top = banner && h('div', { class: 'notice', role: 'status' }, banner, ' ', button('Hide', () => {
    banner = null;
    route();
  }));
  app.replaceChildren(...[top, ...children].flat(Infinity).filter(Boolean));
  window.scrollTo(0, 0);
}

function route() {
  newDay();
  closeCard();
  keys = null;
  const name = location.hash.slice(1);
  const views = { today: showToday, topics: showTopics, words: showWords, settings: showSettings, round: showRound };
  const view = Object.hasOwn(views, name) ? name : 'today';
  for (const link of document.querySelectorAll('nav a')) {
    if (link.getAttribute('href') === `#${view}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  views[view]();
}

// ---- Rule cards ----

function ruleCard(topic) {
  const { card } = topic;
  if (!card) return h('p', {}, 'This topic has no rule card yet.');
  const [head, ...rows] = card.table ?? [];
  return h('div', { class: 'rule' },
    h('p', {}, card.rule),
    head && h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, head.map((cell) => h('th', { scope: 'col' }, cell)))),
      h('tbody', {}, rows.map((row) => h('tr', {}, row.map((cell) => h('td', {}, cell))))))),
    h('p', {}, h('strong', {}, 'Compare: '), card.contrast),
    card.watch && [h('p', { class: 'label' }, 'Watch out'), h('ul', { class: 'watch' }, card.watch.map((line) => de('li', {}, line)))]);
}

function openRule(topic) {
  closeCard();
  const dialog = h('dialog', { class: 'rule-dialog', 'aria-labelledby': 'rule-title' },
    h('h2', { id: 'rule-title' }, topic.title),
    de('p', { class: 'term' }, topic.de),
    ruleCard(topic),
    h('div', { class: 'actions' }, button('Close', () => dialog.close(), primary)));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

// ---- Sessions ----

function play(key) {
  const session = sessions[key];
  const entry = nextEntry(session);
  if (!entry) {
    progress = finishSession(progress, session, day);
    persist();
    showSummary(key);
  } else if (entry.card) {
    showIntro(key, topicOf(entry.card));
  } else {
    showExercise(key, buildExercise(content, entry, progress.settings, random));
  }
}

function advance(key, result) {
  const out = record(content, progress, sessions[key], result, day);
  progress = out.progress;
  sessions[key] = out.session;
  persist();
  play(key);
}

function sessionHead(key, topic, exercise = null) {
  const { done, left } = sessionCount(sessions[key]);
  const name = key === 'daily' ? 'Today' : sessions[key].kind === 'more' ? 'More practice' : 'Topic round';
  return h('header', { class: 'ex-head' },
    h('span', {}, `${name} · ${Math.min(done + 1, done + left)} of ${done + left}`),
    h('span', { class: 'ex-topic' }, `${LEVEL[topic.group]} · ${topic.title}`),
    exercise?.repair && h('span', { class: 'chip' }, 'Again'),
    exercise && h('span', { class: 'chip' }, CONTEXT[exercise.context]));
}

function showIntro(key, topic) {
  const go = button('Start practising', () => advance(key), primary);
  show(sessionHead(key, topic),
    h('p', { class: 'label' }, 'New topic'),
    h('h1', {}, topic.title),
    de('p', { class: 'term' }, topic.de),
    ruleCard(topic),
    h('div', { class: 'actions' }, go));
  quietFocus(go);
}

/** The words of a sentence as nodes. Before the answer (`ask`) a look-up is counted and the gap is `gapNode`. */
function words(tokens, ask, gapNode = null) {
  const looked = (token) => {
    progress = countLookup(progress, token);
    saveProgress(store, progress);
  };
  return tokens.flatMap((token, i) => {
    let word = null;
    if (token.gap && ask) word = gapNode;
    else if (token.word) {
      word = h(token.gap ? 'mark' : 'span', {}, token.word);
      if (token.gloss) lookupTarget(word, token.gloss, ask ? () => looked(token) : undefined);
    }
    return [i ? ' ' : null, token.lead, word, token.trail].filter(Boolean);
  });
}

/** Keys for ä, ö, ü and ß next to a typed answer. */
function umlauts(input) {
  const insert = (letter) => {
    const at = [input.selectionStart ?? input.value.length, input.selectionEnd ?? input.value.length];
    input.setRangeText(letter, at[0], at[1], 'end');
    input.dispatchEvent(new Event('input'));
    input.focus();
  };
  return h('div', { class: 'umlauts', role: 'group', 'aria-label': 'Special letters' },
    [...'äöüßÄÖÜ'].map((letter) => h('button', { type: 'button', class: 'umlaut', lang: 'de', 'aria-label': `Insert ${letter}`, onclick: () => insert(letter) }, letter)));
}

function textInput(label, cls) {
  return h('input', { type: 'text', class: cls, lang: 'de', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': label });
}

function showExercise(key, exercise) {
  const answer = (input) => showFeedback(key, exercise, checkAnswer(exercise, input));
  let body;
  let focus = null;
  if (exercise.type === 'choose-form' || exercise.type === 'choose-sentence') {
    const options = exercise.options.map((option, i) => de('button', { type: 'button', class: 'opt', onclick: () => answer(option) },
      h('span', { class: 'key', 'aria-hidden': 'true' }, i + 1), option));
    const gap = h('span', { class: 'gap' }, h('span', { class: 'sr' }, 'gap'));
    body = [
      exercise.tokens && de('p', { class: 'sentence' }, words(exercise.tokens, true, gap)),
      h('div', { class: exercise.tokens ? 'opts' : 'opts column', role: 'group', 'aria-label': 'Answers' }, options),
    ];
    keys = (event) => {
      const n = Number(event.key);
      if (Number.isInteger(n) && n >= 1 && n <= options.length && !isControl(event.target)) answer(exercise.options[n - 1]);
    };
  } else if (exercise.type === 'tiles') {
    const placed = [];
    const line = de('div', { class: 'tile-line', role: 'group', 'aria-label': 'Your sentence' });
    const bank = de('div', { class: 'tile-bank', role: 'group', 'aria-label': 'Words to place' });
    const check = button('Check', () => answer(placed.map((tile) => tile.word)), primary);
    const tileButton = (tile, used) => {
      const el = h('button', { type: 'button', class: 'tile', onclick: () => {
        if (used) placed.splice(placed.indexOf(tile), 1);
        else placed.push(tile);
        draw(true);
      } }, tile.word);
      return tile.gloss ? lookupTarget(el, tile.gloss, () => {
        progress = countLookup(progress, tile);
        saveProgress(store, progress);
      }) : el;
    };
    const draw = (refocus) => {
      closeCard();
      line.replaceChildren(...placed.map((tile) => tileButton(tile, true)));
      bank.replaceChildren(...exercise.tiles.filter((tile) => !placed.includes(tile)).map((tile) => tileButton(tile, false)));
      check.disabled = placed.length !== exercise.tiles.length;
      if (refocus) quietFocus(bank.firstElementChild ?? check);
    };
    draw(false);
    body = [line, bank, h('div', { class: 'actions' }, check)];
    keys = (event) => {
      if (event.key === 'Enter' && !check.disabled && !isControl(event.target)) check.click();
    };
    focus = () => quietFocus(bank.firstElementChild);
  } else {
    const whole = exercise.type === 'type-sentence';
    const input = textInput(whole ? 'The sentence in German' : 'The missing form', whole ? 'line-input' : 'gap-input');
    const check = () => input.value.trim() && answer(input.value);
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      check();
    });
    body = [
      whole ? input : de('p', { class: 'sentence' }, words(exercise.tokens, true, input), exercise.cue && h('span', { class: 'cue' }, ` (${exercise.cue})`)),
      umlauts(input),
      h('div', { class: 'actions' }, button('Check', check, primary)),
    ];
    focus = () => input.focus();
  }
  const main = h('section', { class: 'exercise', tabindex: '-1', 'aria-label': 'Exercise' },
    h('p', { class: 'prompt' }, PROMPT[exercise.type]),
    exercise.showEnglish && h('p', { class: exercise.type === 'type-sentence' ? 'sentence english-ask' : 'english' }, exercise.en),
    body);
  show(sessionHead(key, topicOf(exercise.topic), exercise), main);
  if (focus) focus();
  else quietFocus(main);
}

function showFeedback(key, exercise, outcome) {
  closeCard();
  const fb = feedback(content, exercise, outcome);
  const right = fb.verdict === 'correct';
  const next = button('Continue', () => advance(key, right ? 'correct' : 'wrong'), primary);
  let retype = null;
  let retypeInput = null;
  if (fb.retype) {
    const whole = exercise.type === 'type-sentence';
    retypeInput = textInput('The correct answer', whole ? 'line-input' : 'gap-input');
    const state = h('span', { class: 'retype-ok', 'aria-live': 'polite' });
    next.disabled = true;
    retypeInput.addEventListener('input', () => {
      next.disabled = !retypeOk(exercise, retypeInput.value);
      state.textContent = next.disabled ? '' : '✓ Right';
    });
    retypeInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (!next.disabled) next.click();
    });
    retype = h('div', { class: 'retype' },
      h('p', { class: 'label' }, `Type the correct ${whole ? 'sentence' : 'form'} once to go on`), retypeInput, ' ', state, umlauts(retypeInput));
  }
  const slip = (s) => (s.type === 'capital'
    ? h('li', {}, 'Capital letter: ', de('s', {}, s.typed ?? ''), ' → ', de('strong', {}, s.correct))
    : h('li', {}, 'A comma is missing after ', de('strong', {}, s.after), '.'));
  const block = h('section', { class: `feedback ${right ? 'ok' : 'no'}`, tabindex: '-1', 'aria-label': 'Result' },
    h('p', { class: 'verdict' }, h('span', { 'aria-hidden': 'true' }, right ? '✓ ' : '✗ '), right ? de('span', {}, 'Richtig') : 'Not yet'),
    de('p', { class: 'sentence' }, words(fb.tokens, false)),
    h('p', { class: 'english' }, fb.en),
    fb.given && h('p', { class: 'given' }, 'Your answer: ', de('s', {}, fb.given)),
    fb.diff && h('p', { class: 'given' }, 'Word by word: ', de('span', {}, fb.diff.flatMap((part, i) => [
      i ? ' ' : null, part.op === 'same' ? part.word : h(part.op === 'missing' ? 'ins' : 'del', {}, part.word),
    ].filter(Boolean)))),
    h('p', { class: 'why' }, fb.why),
    fb.wrongReason && h('p', { class: 'why' }, h('strong', {}, 'Why not your answer: '), fb.wrongReason),
    fb.slips.length > 0 && h('ul', { class: 'slips' }, fb.slips.map(slip)),
    retype,
    h('div', { class: 'actions' },
      button('More about this rule', () => openRule(topicOf(fb.topic))),
      fb.canGuess && button('I guessed', () => advance(key, 'guessed')),
      fb.canAccept && button('My answer was also right', () => showFeedback(key, exercise, acceptAnswer(outcome))),
      next));
  keys = (event) => {
    if (event.key === 'Enter' && !next.disabled && !isControl(event.target)) next.click();
  };
  show(sessionHead(key, topicOf(exercise.topic), exercise), block);
  if (retypeInput) retypeInput.focus();
  else quietFocus(block);
}

function startRound(session) {
  if (!nextEntry(session)) {
    banner = 'There is nothing more to practise right now.';
    route();
    return;
  }
  sessions.round = session;
  saveSessions(store, sessions);
  if (location.hash === '#round') route();
  else location.hash = '#round';
}

function showSummary(key) {
  const session = sessions[key] ?? { kind: 'daily', queue: [], done: 0, first: 0, right: 0 };
  const s = summary(content, progress, session, day);
  const stat = (label, value) => h('div', {}, h('dt', {}, label), h('dd', {}, value));
  const title = h('h1', { tabindex: '-1' }, key === 'round' ? 'Round done' : 'Done for today');
  show(title,
    h('dl', { class: 'stats' },
      stat('Exercises', s.done),
      stat('Right at the first try', s.accuracy === null ? '–' : `${Math.round(s.accuracy * 100)}%`),
      stat('Reviews due tomorrow', s.dueTomorrow),
      stat('Streak', count(s.streak, 'day')),
      s.daysToExam !== null && stat('Days to the exam', s.daysToExam)),
    h('div', { class: 'actions' },
      button('Practise more', () => startRound(buildMoreRound(content, progress, { today: day, random })), primary),
      h('a', { class: 'btn', href: '#topics' }, 'Choose a topic')));
  quietFocus(title);
}

function showToday() {
  if (!sessions.daily && !doneToday(progress, day)) {
    sessions.daily = buildSession(content, progress, { today: day, random });
    saveSessions(store, sessions);
  }
  const session = sessions.daily;
  if (session && nextEntry(session)) play('daily');
  else if (session?.done > 0 || doneToday(progress, day)) showSummary('daily');
  else {
    show(h('h1', { tabindex: '-1' }, 'Today'),
      h('p', {}, 'Nothing is due today, and there is no new sentence in the contexts that are switched on.'),
      h('div', { class: 'actions' },
        button('Practise more', () => startRound(buildMoreRound(content, progress, { today: day, random })), primary),
        h('a', { class: 'btn', href: '#topics' }, 'Choose a topic')));
  }
}

function showRound() {
  const session = sessions.round;
  if (session && nextEntry(session)) play('round');
  else if (session?.done > 0) showSummary('round');
  else show(h('h1', { tabindex: '-1' }, 'No round is open'), h('p', {}, h('a', { href: '#topics' }, 'Choose a topic to practise.')));
}

// ---- Topics, words, settings ----

function topicRow(topic) {
  const state = topicState(topic, progress, day);
  const total = topic.items.length;
  const soon = state.state === 'soon';
  const status = soon ? 'Coming soon' : state.seen === 0 ? `New · ${count(total, 'sentence')}` : `${state.seen} of ${total} seen${state.due ? ` · ${state.due} due` : ''}`;
  const context = h('select', { 'aria-label': `Context for ${topic.title}` },
    h('option', { value: '' }, 'All contexts'), Object.entries(CONTEXT).map(([value, label]) => h('option', { value }, label)));
  const practise = () => startRound(buildTopicRound(content, progress, topic.id, { today: day, context: context.value || null, random }));
  return h('li', { class: soon ? 'topic soon' : 'topic' },
    h('div', { class: 'topic-main' },
      h('span', { class: 'topic-title' }, topic.title),
      de('span', { class: 'term' }, topic.de),
      h('span', { class: 'topic-status' }, status),
      !soon && h('progress', { max: total, value: state.seen, 'aria-label': `Sentences seen of ${topic.title}` })),
    !soon && h('div', { class: 'topic-actions' }, button('Rule', () => openRule(topic)), context, button('Practise', practise)));
}

function showTopics() {
  const written = content.topics.filter((topic) => topic.written).length;
  const title = h('h1', { tabindex: '-1' }, 'Topics');
  show(title,
    h('p', { class: 'lead' }, written === content.topics.length
      ? `All ${written} topics have phrases.`
      : `${written} of ${content.topics.length} topics have phrases so far. The others are coming soon.`),
    GROUPS.map(([group, name]) => {
      const list = content.topics.filter((topic) => topic.group === group);
      return h('section', {}, h('h2', {}, name), h('ol', { class: 'topics', start: content.topics.indexOf(list[0]) + 1 }, list.map(topicRow)));
    }));
  quietFocus(title);
}

function showWords() {
  const list = frequentWords(progress);
  const title = h('h1', { tabindex: '-1' }, 'Words');
  show(title,
    h('p', { class: 'lead' }, 'The words that you looked up three or more times before answering.'),
    list.length === 0
      ? h('p', {}, 'No words yet. Point at a word in an exercise to see its meaning.')
      : h('div', { class: 'table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Word', 'Meaning', 'Grammar', 'Look-ups'].map((cell) => h('th', { scope: 'col' }, cell)))),
        h('tbody', {}, list.map((w) => h('tr', {}, de('th', { scope: 'row' }, w.word), h('td', {}, w.meaning), h('td', {}, w.note), h('td', {}, w.count)))))));
  quietFocus(title);
}

/** After a change of the settings the open daily session is planned again; its counts stay. */
function replanDaily() {
  const old = sessions.daily;
  if (!old || !nextEntry(old)) return;
  sessions.daily = { ...buildSession(content, progress, { today: day, random }), done: old.done, first: old.first, right: old.right };
}

function showSettings(message = null) {
  const s = progress.settings;
  const set = (changes) => {
    try {
      progress = changeSettings(progress, changes);
    } catch (error) {
      showSettings(`Not saved: ${error.message}.`);
      return;
    }
    replanDaily();
    persist();
    showSettings('Saved.');
  };
  const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
  const number = (name, label) => {
    const [min, max] = LIMITS[name];
    const input = h('input', { type: 'number', min, max, step: 1, value: s[name] });
    input.addEventListener('change', () => set({ [name]: Number(input.value) }));
    return field(`${label} (${min} to ${max})`, input);
  };
  const check = (label, checked, onchange) => {
    const input = h('input', { type: 'checkbox', checked });
    input.addEventListener('change', () => onchange(input.checked));
    return h('label', { class: 'check' }, input, label);
  };
  const exam = h('input', { type: 'date', value: s.examDate ?? '' });
  exam.addEventListener('change', () => set({ examDate: exam.value || null }));

  const fresh = () => {
    sessions = { day, daily: null, round: null };
  };
  const saveFile = () => {
    const url = URL.createObjectURL(new Blob([exportProgress(progress)], { type: 'application/json' }));
    const link = h('a', { href: url, download: `anpfiff-progress-${day}.json` });
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
  const ask = h('p', { class: 'confirm', role: 'status' });
  const file = h('input', { type: 'file', accept: 'application/json,.json' });
  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    const read = importProgress(await file.files[0].text());
    if (read.error) {
      ask.replaceChildren(`The file was not imported: ${read.error}.`);
      return;
    }
    ask.replaceChildren(`Replace your progress with this file (${count(Object.keys(read.progress.boxes).length, 'sentence')} practised)? `,
      button('Replace', () => {
        progress = read.progress;
        fresh();
        persist();
        showSettings('The progress was imported.');
      }, primary), ' ', button('Cancel', () => showSettings()));
  });
  const reset = () => ask.replaceChildren('Delete all your progress? This cannot be undone. ',
    button('Yes, reset', () => {
      progress = resetProgress(store);
      fresh();
      showSettings('The progress was reset.');
    }, { class: 'btn danger' }), ' ', button('Cancel', () => showSettings()));

  const title = h('h1', { tabindex: '-1' }, 'Settings');
  show(title,
    message && h('p', { class: 'notice', role: 'status' }, message),
    h('fieldset', {}, h('legend', {}, 'Practice'),
      field('Exam date', exam), number('sessionSize', 'Exercises per session'), number('newTopicsPerDay', 'New topics per day')),
    h('fieldset', {}, h('legend', {}, 'Contexts'),
      Object.entries(CONTEXT).map(([name, label]) => check(label, s.contexts[name], (on) => set({ contexts: { [name]: on } })))),
    h('fieldset', {}, h('legend', {}, 'Exercises'),
      check('Type answers in the A2 extra topics too', s.typeExtra, (on) => set({ typeExtra: on })),
      check('Show the English sentence before answering', s.englishFirst, (on) => set({ englishFirst: on }))),
    h('fieldset', {}, h('legend', {}, 'Your progress'),
      h('p', {}, 'Your progress is saved in this browser only. Export it to keep a copy or to move it to another device.'),
      h('div', { class: 'actions' }, button('Export', saveFile), field('Import a file', file), button('Reset', reset)),
      ask));
  if (!message) quietFocus(title);
}

async function boot() {
  store = openStore();
  setupCard();
  try {
    content = await loadContent(async (path) => {
      const response = await fetch(`content/${path}`);
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      return response.json();
    });
  } catch (error) {
    app.replaceChildren(h('p', { class: 'notice', role: 'alert' }, `The content could not be loaded (${error.message}). Reload the page to try again.`));
    return;
  }
  const loaded = loadProgress(store);
  progress = loaded.progress;
  if (loaded.error) banner = `Your saved progress could not be read: ${loaded.error}. It is replaced when you answer an exercise.`;
  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', (event) => {
    if (!document.querySelector('dialog[open]') && !event.ctrlKey && !event.metaKey && !event.altKey) keys?.(event);
  });
  route();
}

boot();
