// Random order. No DOM and no Node imports. The random source is injected: `random()` returns
// a number from 0 up to, but not including, 1. The page passes Math.random, a test its own.

/** A copy of a list in random order. */
export function shuffle(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
