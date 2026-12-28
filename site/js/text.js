// Words and gaps of a German sentence. No DOM and no Node imports: the page and the
// validator both use this file, so they agree on what a word is.

const LEAD = /^[^\p{L}\p{N}]*/u;
const TRAIL = /[^\p{L}\p{N}]*$/u;

/**
 * The space-separated chunks of a text as { lead, word, trail, from, to }; from and to are the place of the word.
 * Braces have no meaning here, so this also reads a text that the learner typed.
 */
export function chunks(text) {
  return [...text.matchAll(/\S+/g)].map((m) => {
    const lead = m[0].match(LEAD)[0];
    const word = m[0].slice(lead.length).replace(TRAIL, '');
    const from = m.index + lead.length;
    return { lead, word, trail: m[0].slice(lead.length + word.length), from, to: from + word.length };
  });
}

/**
 * Split a sentence with an optional {gap} into its plain text and the gap: { text, answer,
 * start, end }. Without a gap, answer is null and start and end are -1.
 * Throws when the braces are not exactly one {…} pair with text inside.
 */
export function parseGap(de) {
  const open = de.indexOf('{');
  const close = de.indexOf('}');
  if (open < 0 && close < 0) return { text: de, answer: null, start: -1, end: -1 };
  const answer = de.slice(open + 1, close);
  if (open < 0 || close < open || /[{}]/.test(answer + de.slice(close + 1)) || !answer.trim()) {
    throw new Error('the gap must be one {…} pair with text inside');
  }
  return { text: de.slice(0, open) + answer + de.slice(close + 1), answer, start: open, end: close - 1 };
}

/**
 * The chunks of a sentence as tokens { lead, word, trail, n, gap }.
 * word is the chunk without the punctuation around it ('' when the chunk is only punctuation),
 * so E-Mail, USB-Stick and 2:1 are one word. n says which occurrence of the word this is in
 * the sentence, capital letters ignored: it is the 2 of "der@2". gap is true inside the {gap}.
 * Throws when the gap does not begin and end with a whole word.
 */
export function tokenize(de) {
  const { text, start, end } = parseGap(de);
  const seen = new Map();
  let opens = start < 0;
  let closes = start < 0;
  const tokens = chunks(text).map(({ lead, word, trail, from, to }) => {
    const key = word.toLowerCase();
    if (word) seen.set(key, (seen.get(key) ?? 0) + 1);
    opens ||= word !== '' && from === start;
    closes ||= word !== '' && to === end;
    return { lead, word, trail, n: word ? seen.get(key) : 0, gap: word !== '' && from >= start && to <= end };
  });
  if (!opens || !closes) throw new Error('the gap must hold whole words');
  return tokens;
}

/** True for a pure number or a score such as 7, 9.15 or 2:1. These need no gloss. */
export function isNumber(word) {
  return /^\d+([.,:]\d+)*$/.test(word);
}

/** The words of a text in lower case with one space between them, to compare two texts without punctuation and capitals. */
export function plainWords(text) {
  return chunks(text).map((c) => c.word.toLowerCase()).filter(Boolean).join(' ');
}

/** The plain sentence with `fill` in place of the answer of its gap. */
export function fillGap(de, fill) {
  const { text, start, end } = parseGap(de);
  return start < 0 ? text : text.slice(0, start) + fill + text.slice(end);
}
