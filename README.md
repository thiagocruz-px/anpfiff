# Anpfiff

Anpfiff ("kick-off") is a page for daily German grammar practice, aimed at the Goethe-Zertifikat A1 and A2 exams: https://thiagocruz-px.github.io/deutsch-grammar/

- Every exercise is followed by the correct sentence, its English translation and a short reason.
- Every German word shows its English meaning on hover, tap or focus.
- Sentences come from daily life, IT work and football.
- Reviews are spaced over days; a sentence you miss comes back sooner.

Status: the page works, and 11 of the 80 topics have phrases so far (30 sentences per topic). Topics
without phrases show as "coming soon".

- Design: [`docs/superpowers/specs/2026-12-28-deutsch-grammar-design.md`](docs/superpowers/specs/2026-12-28-deutsch-grammar-design.md)
- Research: [`docs/research/goethe-a1-a2-grammar-syllabus.md`](docs/research/goethe-a1-a2-grammar-syllabus.md)

## Develop

Node 24 or later. There are no dependencies to install.

```bash
npm test           # the unit tests (node --test), then the content checks
npm run validate   # the content checks only
npm run serve      # site/ at http://127.0.0.1:8080/deutsch-grammar/
```

How the content is organised:

- `site/content/topics.json`: the 80 topics in learning order, each with the pack it belongs to.
- `site/content/packs/<pack>.json`: the rule cards and the sentences of the 10 topics of a pack.
- `site/content/lexicon/core.json` and `lexicon/<pack>.json`: the English meaning of every
  German word of the sentences.
- `site/js/`: modules without DOM code that load the content, split a sentence into words and
  look up a meaning. The page and `tools/validate-content.mjs` use the same modules.
- `site/js/ui/` is the page itself: views, hover meanings and keyboard handling. It holds no
  learning rule.
- `site/js/` also has the learning logic: review boxes, sessions, exercises, answer checks and
  saved progress. The page passes it the clock, the random source and the store, and
  `tests/walkthrough.test.js` shows the modules together over the first days of a learner.

A topic with no card and no sentences is "not written yet": the checks count it and pass, so
packs can land one at a time. `node tools/validate-content.mjs --complete` fails until all 80
topics are written. To write content, read [`docs/content-authoring.md`](docs/content-authoring.md).
