# Deutsch grammar practice page: design

Date: 2026-12-28. Status: approved by the owner in the chat (static site, daily session,
hover meanings, explanations in English, public repository with GitHub Pages).

The research behind the numbers and the topic list is in
[`docs/research/goethe-a1-a2-grammar-syllabus.md`](../../research/goethe-a1-a2-grammar-syllabus.md).

## Why

One adult learner uses this page every day to prepare for the Goethe-Zertifikat A1 and then A2.
They learn by repetition. They asked for three things:

- an explanation after every exercise,
- the meaning of a word when the mouse is over it,
- a large number of sentences from daily life, IT work and football.

Neither exam has a grammar section. A1 is marked on being understood, and A2 scores structures
inside writing and speaking. So the page must make the learner **produce** a core set of
structures and **recognise** the rest.

## Goals, non-goals, anti-goals

**Goals**

- A daily session of about 15 minutes that mixes due reviews with new material.
- Every answer is followed at once by the correct sentence, its English translation and a short
  reason.
- Every German word shows its English meaning and a short grammar note on hover, tap or focus.
- All A1 and A2 grammar topics (80), each with 30 original sentences: 10 from daily life, 10 from
  IT work and 10 from football (the validator asks for at least 18 and 6).
- Works from GitHub Pages with no server. Progress stays in the browser and can be exported.

**Non-goals:** accounts, a server, sync between devices, listening or speaking practice, B1
grammar, a mobile app.

**Anti-goals** (the page fails if these happen, even when it works):

- Wrong German. The review schedule drills whatever it is given.
- A hint that shows the tested form before the learner answers.
- Long explanations that nobody reads.
- Sentences copied from the Goethe word lists or from course books. All sentences are original.

## Approaches considered

1. **Static site with plain JavaScript modules and JSON content (chosen).** No build step and no
   dependencies. Content is data, so sentences can be added without touching code, and a
   validator can check every sentence in CI.
2. **Anki deck.** It has the review schedule, but no hover meanings and weak explanations.
3. **App with a back end and accounts.** More to run and maintain for one user.
4. **A framework with a build step (React, Vite).** It adds dependencies and a build for an app
   with four screens.

## What the learner sees

Four views: **Today**, **Topics**, **Words** and **Settings**.

```
 Today · 7 of 24              A1 · Accusative articles           IT
 ────────────────────────────────────────────────────────────────────
   Ich brauche  ______  neuen Laptop.                        (ein)

   [ ein ]     [ einen ]     [ einem ]

 ✓ Ich brauche einen neuen Laptop.
   I need a new laptop.
   brauchen takes an accusative object; masculine "ein" becomes "einen".
   ein: nominative form · einem: dative, but brauchen needs the accusative
   [More about this rule]   [I guessed]                    [Continue ⏎]
```

- **Today** runs the daily session and ends with a summary: exercises done, accuracy, reviews
  due tomorrow, streak, days to the exam. A "Practise more" button starts an extra round.
- **Topics** lists the 80 topics in three groups (A1, A2 core, A2 extra) with a rule card and
  the progress of each. Any topic can be practised on its own, filtered by context.
- **Words** lists the words the learner looked up three or more times.
- **Settings**: exam date, session size, new topics per day, contexts on or off, typing for the
  A2 extra topics, "show English before answering", export, import and reset of progress.

### Hover meanings

- Every German word in a sentence is a hover target with a dotted underline. Hover, tap and
  keyboard focus all open the same small card: the meaning in bold, then a short grammar note,
  for example **file** · die Datei, -en or **the** · masculine, dative.
- Before the answer, the gap and the answer options have no card. After the answer every word
  has one.
- Each look-up before answering is counted per word. It does not change the review schedule.

### Exercise ladder

One authored sentence serves every exercise type. The type depends on how well the learner
knows the sentence.

| Step | Gap sentence | Word-order sentence |
|---|---|---|
| 1 | choose the missing form | choose the correct sentence |
| 2 | type the missing form (a cue such as the base form is shown) | put the word tiles in order |
| 3 | type the whole sentence in German from the English | the same |

Topics in "recognise" mode stop at step 2.

### After each answer

- Verdict in neutral words ("Richtig" or "Not yet"), with no points and no lives.
- The full correct sentence with the tested form highlighted, and the learner's wrong form next
  to it.
- The English translation.
- One reason of 8 to 40 words about this sentence.
- For a wrong choice, the reason why that option is wrong.
- "More about this rule" opens the rule card of the topic.
- After a wrong typed answer the learner types the correct form once before going on.
- After a correct answer an "I guessed" button keeps the sentence at its current step.

## Learning rules

The defaults come from the research. The four marked (setting) can be changed in Settings.

- **Review boxes:** five boxes with gaps of 1, 3, 7, 14 and 30 days. Correct moves a sentence up
  one box. Wrong moves it to box 1.
- **Exam date (setting):** the longest gap is the smaller of 30 days and 20% of the days left.
- **Repair in the same session:** a failed sentence comes back after about four other exercises
  until it is answered correctly once. It is then due the next day.
- **Session (setting):** 24 exercises. Due reviews first, at most 20. Then one new topic: its
  rule card and its first 6 sentences, 2 per context. Then fresh sentences from topics already
  introduced, weakest topic first, until the session is full.
- **No new topic** on a day with more than 20 due reviews.
- **New topics per day (setting):** 1. Zero pauses new material.
- **Fresh sentences** of a known topic start at step 2, because the rule is not new.
- **Step by box:** box 1 is step 1, box 2 is step 2, boxes 3 to 5 are step 3.
- **Typed answers:** `ae`, `oe`, `ue` and `ss` count as `ä`, `ö`, `ü` and `ß`, and on-screen
  keys for those letters are shown. A wrong capital letter or a missing comma is shown but not
  counted as an error. In a typed translation a different wording is shown as a word-by-word
  difference with a "My answer was also right" button.
- **Streak:** one missed day a week does not break it.
- **Contexts (setting):** daily life, IT and football can each be switched off.

## Technical shape

```
site/                         what GitHub Pages serves
  index.html
  css/
  js/                         ES modules, no build step, no dependencies
  content/
    topics.json               the 80 topics in learning order
    lexicon/core.json         function words and other very common forms
    lexicon/<pack>.json       words first used by that pack
    packs/<pack>.json         rule cards and sentences of that pack
tools/validate-content.mjs    content checks, run by npm test
tools/serve.mjs               local static server
tests/                        node --test unit tests for the pure logic
docs/content-authoring.md     how to write sentences, glosses and rule cards
.github/workflows/ci.yml      npm test on every pull request
.github/workflows/pages.yml   npm test, then deploy site/ on a push to main
```

- Logic that can be tested without a browser lives in pure modules: review schedule, session
  building, tokenising, gloss look-up, answer checking, content loading.
- Progress is one versioned JSON value in `localStorage`.
- Node 24 for tests and tools. No runtime or development dependencies.

## Content contract

### Topics: `site/content/topics.json`

An ordered array. Each topic has `id`, `title` (English), `de` (the German term), `group`
(`a1`, `a2` or `a2x`), `mode` (`produce` or `recognise`) and `pack`.

### Packs: `site/content/packs/<pack>.json`

```json
{
  "pack": "a1-2",
  "cards": {
    "a1-akkusativ": {
      "rule": "Two or three short sentences in English.",
      "table": [["", "masc.", "fem.", "neut.", "plural"], ["Nom.", "der", "die", "das", "die"]],
      "contrast": "One sentence that sets this rule against its nearest neighbour.",
      "watch": ["✗ Ich habe ein Hund. → Ich habe einen Hund."]
    }
  },
  "items": []
}
```

Every topic has exactly one card. `table` and `watch` are optional.

### Sentences

A **gap sentence** tests one form:

```json
{
  "id": "a1-akkusativ.it.03",
  "t": "a1-akkusativ",
  "c": "it",
  "de": "Ich brauche {einen} neuen Laptop.",
  "en": "I need a new laptop.",
  "cue": "ein",
  "opts": {
    "ein": "Nominative form; the laptop is the object here.",
    "einem": "Dative; brauchen takes the accusative."
  },
  "why": "brauchen takes an accusative object; masculine ein becomes einen.",
  "g": { "neuen": "new | accusative masculine ending -en" }
}
```

A **word-order sentence** tests the order of the words:

```json
{
  "id": "a1-verbzweit.fb.02",
  "t": "a1-verbzweit",
  "c": "fb",
  "de": "Heute spielt die Mannschaft zu Hause.",
  "en": "Today the team is playing at home.",
  "bad": {
    "Heute die Mannschaft spielt zu Hause.": "The verb must be in second position; after Heute the subject follows the verb."
  },
  "why": "Heute fills the first position, so the verb comes next and the subject follows it."
}
```

- `id` is `<topic>.<context>.<two digits>`; `c` is `daily`, `it` or `fb`.
- `de` has exactly one `{gap}` when `opts` is present and none when `bad` is present. A sentence
  has `opts` or `bad`, never both. A gap can hold more than one word.
- `opts` has two or three wrong fills, `bad` one or two wrong sentences. Each has a reason.
- `cue` is what the learner sees at step 2 of a gap sentence: a base form, an infinitive or a
  short English hint.
- `why` is 8 to 40 words, in English, about this sentence.
- `alt` (optional) lists other German sentences that are also fully correct translations.
- `g` (optional) overrides or picks glosses for this sentence.
- The first 6 sentences of a topic are its introduction set: 2 per context, the clearest ones.

### Lexicon

```json
{
  "und": "and",
  "Datei": "file | die Datei, -en",
  "gespeichert": "saved | participle of speichern",
  "der": {
    "nom-m": "the | masculine, nominative",
    "dat-f": "the | feminine, dative",
    "gen-f": "of the | feminine, genitive"
  }
}
```

- A value is `"meaning"` or `"meaning | grammar note"`.
- A form with several roles has an object of named variants. A sentence that uses such a form
  must pick one: `"g": { "der": "#dat-f" }`. `"der@2"` targets the second `der` of the sentence.
- A gloss in `g` can also be a full string, for a word whose meaning depends on the sentence.
- Look-up order for a word: the sentence's `g`, then the lexicon of its own pack, then
  `core.json`; in each lexicon the exact form first, then the lower-case form.
- A word is what is left of a space-separated chunk after surrounding punctuation is removed.
  `E-Mail` and `USB-Stick` are one word. Pure numbers and scores such as `2:1` need no gloss.

### Validator

`npm test` fails when:

- a file does not match the shapes above, or an id is used twice;
- a topic that has a card or any sentence has no card, fewer than 18 sentences or fewer than 6
  per context;
- a word of a sentence has no gloss, or a multi-role form has no pick;
- an option equals the answer, a wrong sentence equals the correct one, or two sentences have
  the same German text;
- `why` or an option reason is outside its length limits.

A topic with no card and no sentences is "not written yet". The validator counts such topics
and prints the number, and fails on them only with `--complete`. The page lists them as
"coming soon" and leaves them out of the learning path, so packs can land one at a time.

### Language rules for authors

- Standard German as used in Germany, current spelling.
- Stay inside the grammar of the topic's level, apart from single words that the hover meaning
  covers.
- Prefer `herunterladen`, `hochladen` and `aktualisieren` to `downloaden`, `uploaden` and
  `updaten`, whose participles are disputed. Use `der Laptop`, `die E-Mail`, `die App`,
  `das Update`, `der Link`, `das Konto`, `das Passwort`.
- Check every gender, plural and participle that is not certain in Duden.
- Football sentences practise language. They state no facts about real matches, and they name
  no real people.

## Topics

Mode is `produce` for A1 and A2 core and `recognise` for A2 extra, unless noted.

| # | id | Topic | Pack |
|---|---|---|---|
| 1 | a1-sein | sein in the present | a1-1 |
| 2 | a1-praesens | regular verbs in the present | a1-1 |
| 3 | a1-haben | haben in the present | a1-1 |
| 4 | a1-w-fragen | W-questions | a1-1 |
| 5 | a1-ja-nein-fragen | yes/no questions; ja, nein, doch | a1-1 |
| 6 | a1-artikel | gender; der, die, das and ein, eine | a1-1 |
| 7 | a1-plural | plural forms | a1-1 |
| 8 | a1-kein-nicht | negation with kein and nicht | a1-1 |
| 9 | a1-verbzweit | verb in second position, inversion | a1-1 |
| 10 | a1-vokalwechsel | verbs with a vowel change (du fährst, er liest) | a1-1 |
| 11 | a1-akkusativ | accusative articles | a1-2 |
| 12 | a1-possessiv | possessive articles (mein, dein, sein, ihr, unser, Ihr) | a1-2 |
| 13 | a1-pronomen-akk | personal pronouns in the accusative | a1-2 |
| 14 | a1-es-gibt | es gibt with the accusative | a1-2 |
| 15 | a1-koennen-wollen | können, wollen, möchten and the sentence bracket | a1-2 |
| 16 | a1-muessen-duerfen | müssen, dürfen, sollen; nicht müssen and nicht dürfen | a1-2 |
| 17 | a1-trennbar | separable verbs | a1-2 |
| 18 | a1-untrennbar | inseparable verbs (be-, ver-, er-, ent-) | a1-2 |
| 19 | a1-imperativ | imperative (du, ihr, Sie) | a1-2 |
| 20 | a1-moegen-gern | mögen, gern and möchten | a1-2 |
| 21 | a1-perfekt-haben | Perfekt with haben, regular participles | a1-3 |
| 22 | a1-perfekt-sein | Perfekt with sein | a1-3 |
| 23 | a1-perfekt-unregelmaessig | irregular participles | a1-3 |
| 24 | a1-war-hatte | war and hatte | a1-3 |
| 25 | a1-zeit-praep | time prepositions (um, am, im, von … bis, vor, nach) | a1-3 |
| 26 | a1-uhrzeit-datum | clock time, dates, ordinal numbers | a1-3 |
| 27 | a1-konnektoren | und, oder, aber, denn, dann | a1-3 |
| 28 | a1-wortstellung | time before place; position of nicht | a1-3 |
| 29 | a1-fragepronomen | wer, wen, wem, was; welcher | a1-3 |
| 30 | a1-man-etwas-nichts | man, etwas, nichts, alles | a1-3 |
| 31 | a1-dativ-pronomen | dative pronouns (mir, dir, Ihnen) | a1-4 |
| 32 | a1-dativ-verben | verbs with the dative (helfen, danken, gefallen, gehören) | a1-4 |
| 33 | a1-dativ-praep | dative prepositions (aus, bei, mit, nach, seit, von, zu) | a1-4 |
| 34 | a1-akk-praep | accusative prepositions (für, ohne, gegen, um, durch) | a1-4 |
| 35 | a1-wo-wohin | in, an, auf: Wo? with dative, Wohin? with accusative | a1-4 |
| 36 | a1-orte | nach, in, zu, bei, aus, von with places and people | a1-4 |
| 37 | a1-hoeflich | möchte, würde gern, hätte gern, Könnten Sie …? | a1-4 |
| 38 | a1-adjektiv-praedikativ | adjectives after sein; sehr, zu | a1-4 |
| 39 | a1-lieber-besser-mehr | gern, lieber, am liebsten; besser; mehr | a1-4 |
| 40 | a1-dieser-welcher | dieser, welcher; der, das, die as pronouns | a1-4 |
| 41 | a2-perfekt-alle | Perfekt of separable, inseparable, -ieren and mixed verbs | a2-1 |
| 42 | a2-praeteritum-sein-haben | war and hatte in all persons; es gab | a2-1 |
| 43 | a2-praeteritum-modal | konnte, musste, wollte, durfte, sollte | a2-1 |
| 44 | a2-weil | weil clauses; weil and denn | a2-1 |
| 45 | a2-dass | dass clauses | a2-1 |
| 46 | a2-wenn | wenn clauses | a2-1 |
| 47 | a2-deshalb | deshalb with the verb next | a2-1 |
| 48 | a2-indirekte-frage | indirect questions with a question word | a2-1 |
| 49 | a2-reflexiv | reflexive verbs | a2-1 |
| 50 | a2-konjunktiv-hoeflich | hätte, könnte, würde for requests and wishes | a2-1 |
| 51 | a2-dativ-artikel | dative of all nouns: articles and possessives | a2-2 |
| 52 | a2-dativ-pronomen-alle | ihm, ihr, uns, euch, ihnen | a2-2 |
| 53 | a2-wechselpraep | two-way prepositions (auf, über, unter, vor, hinter, neben, zwischen) | a2-2 |
| 54 | a2-adj-bestimmt | adjective endings after der, die, das | a2-2 |
| 55 | a2-adj-unbestimmt | adjective endings after ein, kein, mein | a2-2 |
| 56 | a2-komparativ | comparative; als and so … wie | a2-2 |
| 57 | a2-superlativ | superlative | a2-2 |
| 58 | a2-seit-bis | seit, bis, ab, vor (ago); montags, einmal | a2-2 |
| 59 | a2-von-genitiv | von for possession; names with -s | a2-2 |
| 60 | a2-euer-alle-jemand | euer; alle, jeder; jemand, niemand; Mit wem? | a2-2 |
| 61 | a2x-relativsatz | relative clauses (nominative, accusative) | a2x-1 |
| 62 | a2x-als-wenn | als for one past event; als and wenn | a2x-1 |
| 63 | a2x-ob | indirect yes/no questions with ob | a2x-1 |
| 64 | a2x-trotzdem-obwohl | trotzdem and obwohl | a2x-1 |
| 65 | a2x-sollte-waere | sollte, wäre, würde with infinitive | a2x-1 |
| 66 | a2x-passiv | passive in the present | a2x-1 |
| 67 | a2x-verben-praep | verbs with fixed prepositions | a2x-1 |
| 68 | a2x-da-wo | darauf and worauf | a2x-1 |
| 69 | a2x-zwei-objekte | dative and accusative objects and their order | a2x-1 |
| 70 | a2x-stellen-stehen | stellen and stehen, legen and liegen | a2x-1 |
| 71 | a2x-adj-ohne-artikel | adjective endings without an article | a2x-2 |
| 72 | a2x-praeteritum-erzaehlen | Präteritum in stories (kam, ging, sagte, gab) | a2x-2 |
| 73 | a2x-um-zu-damit | um … zu and damit | a2x-2 |
| 74 | a2x-infinitiv-zu | infinitive with zu | a2x-2 |
| 75 | a2x-sondern | sondern; nicht nur … sondern auch; entweder … oder | a2x-2 |
| 76 | a2x-lassen-werden | lassen; werden for change and future | a2x-2 |
| 77 | a2x-einer-keiner | einer, keiner, welche; was für ein | a2x-2 |
| 78 | a2x-richtung | durch, entlang, um … herum, an … vorbei, gegenüber | a2x-2 |
| 79 | a2x-n-deklination | n-declension (den Kollegen, dem Kunden) | a2x-2 |
| 80 | a2x-genitiv-wegen | genitive of nouns and wegen | a2x-2 |

Level notes: the A1 list follows the 2022 official A1 handbook plus what A1 courses finish. The
A2 core follows the official lists of 2004 and 2013, because the grammar chapter of the current
A2 handbook is not free. The A2 extra topics are in most A2 course books and in the official A2
model test, but in no free official list.

## Build order

1. **App.** The page, the learning logic, the validator, CI and the Pages workflow,
   `topics.json` with all 80 topics, `core.json`, and two complete seed topics (`a1-akkusativ`
   and `a1-verbzweit`) so every exercise type can be tried.
2. **Content packs,** one job each, after the app is merged: `a1-1`, `a1-2`, `a1-3`, `a1-4`,
   then `a2-1`, `a2-2`, `a2x-1`, `a2x-2`. A pack is 10 topics and 180 sentences, and touches
   only its own pack file and its own lexicon file.

## Left to the builder

Visual design, file names inside `site/js`, the exact wording of the interface, how the hover
card is positioned, and the internal shape of the saved progress.

## Known limits

- The A2 core rests on older official lists (see the level notes).
- Word forms in the research notes were checked mainly against Wiktionary. Authors check Duden
  for anything uncertain.
- No native speaker has reviewed the sentences. The review of each content job checks the
  German, and errors found later are fixed in the pack files.
