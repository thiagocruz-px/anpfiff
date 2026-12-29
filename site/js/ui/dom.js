// Helpers that build DOM nodes. Every text goes into the page as a text node, never as HTML,
// so a text from a content file or from an imported progress file cannot add markup.

/**
 * An element. A prop `on<event>` is a listener; any other prop is an attribute, and `true`
 * gives an attribute without a value. Children are nodes, texts, numbers or lists of them;
 * null, undefined and false are left out.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return el;
}

/** A German text: an element with lang="de". */
export const de = (tag, props, ...children) => h(tag, { lang: 'de', ...props }, ...children);

/** A button that submits nothing. */
export const button = (label, onclick, props = {}) => h('button', { type: 'button', class: 'btn', ...props, onclick }, label);

/** "1 day", "3 days". */
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
