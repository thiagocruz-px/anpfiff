// The hover card: the meaning of a word in bold, then its grammar note.
// A word of a sentence opens it by hover, tap and keyboard focus. A word tile opens it when the
// pointer or the focus rests on it, or by a long press on a touch screen, because a tap moves
// the tile. Escape, a tap elsewhere and leaving the word close the card.
import { h } from './dom.js';

/** How long the pointer or the focus rests on a word before its card opens, in ms. Passing over a word opens nothing. */
const REST = 150;
/** The same for a word tile, and the length of a long press. It is longer, because a tile is also aimed at to move it. */
const REST_TILE = 450;

const targets = new WeakMap(); // element → { gloss, onOpen }
let card = null;
let shown = null; // the element whose card is open
let how = ''; // what opened it: 'hover', 'focus' or 'tap'
let timer = 0; // a card that is about to open or to close
let press = 0; // a long press that is going on
let hovered = null; // what the pointer is on: a target, the card or null
let last = ''; // where the pointer was at its last event
let touch = false; // the last press was not by mouse
let swallow = false; // the click that ends a long press does not also move the tile
let quiet = false; // the page is moving the focus

const isTile = (el) => el.tagName === 'BUTTON';

/**
 * Make an element a look-up target for a gloss { meaning, note } and return it. `onOpen` runs
 * each time its card opens. A button is a word tile; any other element is a word of a sentence.
 */
export function lookupTarget(el, gloss, onOpen) {
  targets.set(el, { gloss, onOpen });
  el.classList.add('w');
  if (!isTile(el)) {
    el.tabIndex = 0;
    el.addEventListener('click', () => (shown === el && how === 'tap' ? closeCard() : open(el, 'tap')));
  }
  return el;
}

/** Put the card above the word, or below it when there is no room, and inside the width of the page. */
function place(el) {
  const word = el.getClientRects()[0] ?? el.getBoundingClientRect();
  card.style.left = '0';
  card.style.top = '0';
  const { width, height } = card.getBoundingClientRect();
  const left = Math.min(word.left + word.width / 2 - width / 2, document.documentElement.clientWidth - width - 8);
  const top = word.top - height - 6 >= 0 ? word.top - height - 6 : word.bottom + 6;
  card.style.left = `${Math.max(8, left) + window.scrollX}px`;
  card.style.top = `${top + window.scrollY}px`;
}

function open(el, by) {
  clearTimeout(timer);
  if (shown === el) {
    if (by !== 'hover') how = by;
    return;
  }
  closeCard();
  const { gloss, onOpen } = targets.get(el);
  card.replaceChildren(h('strong', {}, gloss.meaning), gloss.note ? ` · ${gloss.note}` : '');
  card.hidden = false;
  place(el);
  el.setAttribute('aria-describedby', card.id);
  shown = el;
  how = by;
  onOpen?.();
}

/** Open the card of `el` after its rest time, unless the pointer or the focus leaves it first. */
function arm(el, by) {
  clearTimeout(timer);
  timer = setTimeout(() => el.isConnected && open(el, by), isTile(el) ? REST_TILE : REST);
}

/** Close the card, and drop a card that is about to open. */
export function closeCard() {
  clearTimeout(timer);
  clearTimeout(press);
  if (!shown) return;
  shown.removeAttribute('aria-describedby');
  shown = null;
  how = '';
  card.hidden = true;
}

/** Move the focus to an element without opening its card: the page moved the focus, not the learner. */
export function quietFocus(el) {
  quiet = true;
  el.focus();
  quiet = false;
}

/** Add the card to the page and listen for hover, focus, long press and Escape. */
export function setupCard() {
  card = h('div', { id: 'gloss-card', class: 'gloss-card', role: 'tooltip', hidden: true });
  document.body.append(card);
  const targetOf = (event) => {
    const el = event.target instanceof Element ? event.target.closest('.w') : null;
    return el && targets.has(el) ? el : null;
  };
  const onCard = (event) => event.target instanceof Node && card.contains(event.target);
  const at = (event) => `${event.clientX},${event.clientY}`;

  // Hover needs a pointer that moves: a tile that comes to lie under a resting pointer after
  // a click opens nothing. The card stays open while the pointer is on it.
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || at(event) === last) return;
    last = at(event);
    const el = onCard(event) ? card : targetOf(event);
    if (el === hovered) return;
    hovered = el;
    clearTimeout(timer);
    if (el && el !== card) arm(el, 'hover');
    else if (!el && how === 'hover') timer = setTimeout(closeCard, REST);
  });
  document.documentElement.addEventListener('pointerleave', () => {
    hovered = null;
    if (how === 'hover') closeCard();
  });

  // Keyboard focus. A click also moves the focus, but it is not :focus-visible.
  document.addEventListener('focusin', (event) => {
    const el = targetOf(event);
    if (el && !quiet && el.matches(':focus-visible')) arm(el, 'focus');
  });
  document.addEventListener('focusout', (event) => {
    if (!targetOf(event)) return;
    clearTimeout(timer);
    if (event.target === shown) closeCard();
  });

  // A long press on a tile by touch opens its card, and the click that follows is dropped.
  document.addEventListener('pointerdown', (event) => {
    last = at(event);
    swallow = false;
    touch = event.pointerType !== 'mouse';
    clearTimeout(press);
    const el = targetOf(event);
    if (!touch || !el || !isTile(el)) return;
    press = setTimeout(() => {
      if (!el.isConnected) return;
      swallow = true;
      open(el, 'tap');
    }, REST_TILE);
  });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => clearTimeout(press));
  document.addEventListener('contextmenu', (event) => {
    const el = targetOf(event);
    if (touch && el && isTile(el)) event.preventDefault();
  });
  document.addEventListener('click', (event) => {
    if (swallow) {
      swallow = false;
      event.preventDefault();
      event.stopPropagation();
    } else if (shown && !onCard(event) && targetOf(event) !== shown) {
      closeCard();
    }
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeCard();
  });
  window.addEventListener('resize', closeCard);
}
