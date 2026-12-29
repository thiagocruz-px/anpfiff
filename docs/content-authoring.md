# Writing content

How to write rule cards, sentences and glosses. This guide and the
[design](superpowers/specs/2026-12-28-deutsch-grammar-design.md) are all an author needs. The
validator checks every count, limit and format given here. It cannot check the German or the
wording of an explanation: that is the work of the author.

## Files

| File in `site/content/` | Holds |
|---|---|
| `topics.json` | the 80 topics in learning order; a content pack does not change it |
| `packs/<pack>.json` | the rule cards and the sentences of the 10 topics of one pack |
| `lexicon/<pack>.json` | the words of that pack's sentences that `core.json` does not have |
| `lexicon/core.json` | function words and very common forms, for all packs |

A content pack changes only its own pack file and its own lexicon file. A pack cannot see the
lexicon of another pack: a word that two packs use is in both lexicons, unless it is in
`core.json`. A pack file has these three keys, in this order:

```json
{
  "pack": "a1-2",
  "cards": {"a1-akkusativ": {}},
  "items": []
}
```

`pack` is the name of the file, `cards` has one rule card per topic of the pack, under the
topic id, and `items` is the list of sentences. Write one sentence per line and one lexicon
entry per line, and keep a pack lexicon in alphabetical order. No object uses a key twice, and
no text has a space at its ends or a double space.

## Check your work

```bash
npm run validate                             # the content checks
node tools/validate-content.mjs --complete   # also fails for each topic that is not written yet
npm test                                     # the unit tests, then the content checks
```

The validator prints one line per problem: the file, the id and what is wrong. It takes another
content directory as an argument. A topic is either not written yet (no card and no sentence)
or complete; anything between the two fails.

## A complete topic

- one rule card in `cards`, under the topic id;
- at least 18 sentences in `items`, at least 6 for each context: `daily` (daily life), `it`
  (IT work) and `fb` (football); the published packs hold 30 per topic, 10 per context;
- its first 6 sentences in the file are the introduction set: exactly 2 per context, the
  clearest ones. The learner sees them with the rule card on the day the topic is new.

A topic can use gap sentences, word-order sentences or both. Use the kind that makes the
learner produce the tested form.

## Rule card

```json
"a1-akkusativ": {
  "rule": "Most verbs take their object in the accusative: haben, brauchen, sehen, kaufen. Only the masculine article changes: der becomes den, ein becomes einen, kein becomes keinen. Feminine, neuter and plural articles keep their nominative form.",
  "table": [["", "masculine", "feminine"], ["Nominative", "der, ein, kein", "die, eine, keine"], ["Accusative", "den, einen, keinen", "die, eine, keine"]],
  "contrast": "After sein the noun stays in the nominative (Das ist ein Laptop), but after haben it is the object (Ich habe einen Laptop).",
  "watch": ["✗ Ich habe ein Bruder. → Ich habe einen Bruder."]
}
```

| Field | | Rule |
|---|---|---|
| `rule` | required | 10 to 70 words: two or three short sentences in English |
| `contrast` | required | 5 to 40 words: one sentence that sets the rule against its nearest neighbour |
| `table` | optional | 2 to 10 rows of 2 to 6 cells; all rows the same length; a cell can be `""` |
| `watch` | optional | 1 to 4 typical errors, each written `✗ wrong → right` |

A card has no other fields. Take the rule, its exception and the errors from the tables in the
[research](research/goethe-a1-a2-grammar-syllabus.md).

## Sentences

| Field | Rule |
|---|---|
| `id` | `<topic>.<context>.<two digits>`, for example `a1-akkusativ.it.03`; used once in all content |
| `t` | the topic id; a topic of this pack |
| `c` | `daily`, `it` or `fb` |
| `de` | the German sentence. A gap sentence has exactly one `{gap}`; a word-order sentence has none |
| `en` | the English translation |
| `cue` | gap sentences only: 1 to 5 words, shown when the learner types the form |
| `opts` | gap sentences only: 2 or 3 wrong fills, each with a reason of 3 to 25 words |
| `bad` | word-order sentences only: 1 or 2 wrong sentences, each with a reason of 3 to 25 words |
| `why` | 8 to 40 words in English about this sentence |
| `alt` | optional: other German sentences that are also fully correct translations |
| `g` | optional: glosses for this sentence, see below |

A sentence has `opts` or `bad`, never both, and no other fields. No two sentences in all
content have the same German words.

### A gap sentence tests one form

```json
{"id": "a1-akkusativ.it.05", "t": "a1-akkusativ", "c": "it", "de": "Ich brauche {ein} Passwort für das Konto.", "en": "I need a password for the account.", "cue": "a", "opts": {"einen": "Masculine accusative; Passwort is neuter (das Passwort).", "eine": "Feminine form; Passwort is neuter (das Passwort)."}, "why": "Passwort is neuter, and neuter ein does not change in the accusative.", "g": {"ein": "#akk-n", "das": "#akk-n"}}
```

- The braces hold the answer: one or more whole words (`{einen}`, `{zum Arzt}`), never a part of
  a word, and punctuation stays outside (`{herunter}.`).
- `opts` are the wrong choices of the first exercise. A fill must not give the correct sentence
  or the same sentence as another fill; capital letters and punctuation do not count. Give each
  fill the reason why it is wrong here, not a general rule.
- `cue` is a base form (`kein`), an infinitive (`speichern`) or a short English hint (`a`). It
  must not contain the answer. When an answer of the topic can equal its base form, as `ein`
  does here, use English hints for the whole topic, so that the kind of cue gives nothing away.
- `why` says why this form is right in this sentence. Name the words of the sentence.

### A word-order sentence tests the order of the words

```json
{"id": "a1-verbzweit.it.02", "t": "a1-verbzweit", "c": "it", "de": "Jetzt funktioniert der Drucker wieder.", "en": "Now the printer is working again.", "bad": {"Jetzt der Drucker funktioniert wieder.": "After Jetzt the verb comes first, then the subject der Drucker."}, "why": "Jetzt takes the first position, so funktioniert is second and the subject der Drucker comes after the verb.", "alt": ["Der Drucker funktioniert jetzt wieder."], "g": {"der": "#nom-m"}}
```

- `bad` holds the wrong sentences of the first exercise, with the error that learners really
  make. A wrong sentence must differ from the correct one in more than capitals and punctuation.
- Later the learner puts the words in order. List in `alt` each other order that is also good
  German, or a correct answer is marked wrong. A sentence in `alt` has no braces, differs from
  `de` and from the other `alt` sentences, and is not a wrong sentence or a wrong fill.

## Glosses

Every word of `de` shows its meaning on hover, so every word needs a gloss. A word is what is
left of a space-separated chunk without the punctuation around it: `E-Mail`, `USB-Stick` and
`geht's` are one word each. Numbers and scores (`7`, `9.15`, `2:1`) need no gloss. The words of
`bad`, `alt` and `opts` need none.

### Lexicon entries

```json
{
  "Datei": "file | die Datei, -en",
  "kaputt": "broken",
  "speichere": "save | ich-form of speichern",
  "der": {"nom-m": "the | masculine, nominative", "dat-f": "the | feminine, dative"}
}
```

- A key is one word in the form used in the sentence: nouns and names with a capital letter,
  all other words in lower case.
- A value is `"meaning"` or `"meaning | grammar note"`, with at most one bar.
- Note for a noun: article, noun and plural: `die Datei, -en`; `-` for a plural without change
  (`der Drucker, -`); the whole plural when the vowel changes (`der Ball, Bälle`). Note for a
  verb form: person and infinitive (`er/sie/es-form of halten`), or `participle of speichern`.
- A form with several roles has an object of named variants. Names use lower-case letters,
  digits and hyphens. Every sentence that uses the form must pick one.
- Never give away a tested form in the gloss of another word of the sentence.

### Look-up order

1. the sentence's `g`;
2. the lexicon of the pack: the form as written, then the lower-case form;
3. `core.json`: the form as written, then the lower-case form.

So `Heute` at the start of a sentence finds `heute`. The first entry found is used: when it has
variants and `g` has no pick, the validator fails.

### `g`: picks and glosses for one sentence

```json
"de": "Die Fans feiern {die} Mannschaft.",
"g": {"Die": "#nom-pl", "die@2": "#akk-f"}
```

- `"#name"` picks a named variant. It is taken from the first entry that has this name, in the
  look-up order, so a pack lexicon can add variants to a core word (`"der": {"rel": "who | …"}`).
- A value without `#` is a whole gloss, for a word whose meaning depends on the sentence:
  `"g": {"steht": "is (of a score) | es steht 2:2: the score is 2:2"}`.
- A key is the word as written or in lower case. `"der@2"` targets the second `der` of the
  sentence; the count ignores capital letters, so in the example `Die` is 1 and `die` is 2. A
  key with `@` wins over a key without. Every key must match a word of the sentence.

### Capital letters

The lexicons hold pairs such as `Sie` and `sie`, `Morgen` and `morgen`, `Essen` and `essen`.
Two checks keep a capital letter from finding the wrong one:

- At the start of a sentence (also after `.`, `!`, `?`, `:` or a quotation mark), a word that
  has both a capitalised and a lower-case entry needs an entry in `g`:
  `"g": {"Morgen": "tomorrow"}` or `"g": {"Sie": "#nom-f"}`.
- Inside a sentence, a capitalised word needs its own capitalised entry (or an entry in `g`):
  `Weg` (way) must not find `weg` (away).

### Variants in `core.json`

| Forms | Variant names |
|---|---|
| `der`, `die`, `das`, `den`, `dem`, `des` | case and gender: `nom-m`, `akk-f`, `dat-n`, `gen-pl` …; `das` also has `pron` (this, that) |
| `ein`, `eine`, `einem`, `einer`, `eines` and all forms of `kein` | the same names; `einen` has one role and needs no pick |
| `sie` | `nom-f`, `akk-f`, `nom-pl`, `akk-pl`; `formal` for the formal `Sie` at the start of a sentence |
| `ihr` | `you`, `dat-f`, `her`, `their`; `formal` for `Ihr` at the start of a sentence |
| `ihre`, `ihren`, `ihrem`, `ihrer` | `her`, `their`; `formal` at the start of a sentence |
| `sein` | `be`, `his` |

Inside a sentence the capitalised `Sie`, `Ihr`, `Ihre` and `Ihnen` have their own entries and
need no pick. Read the entry in `core.json` before you rely on it: when its meaning or note
does not fit the sentence (`an` as a part of `anrufen`, `zu` before an infinitive), write the
gloss in `g`.

## Language rules

- Standard German as used in Germany, current spelling, correct and natural.
- Every sentence is original. Do not copy sentences from the Goethe word lists, from course
  books or from the examples in this guide.
- Stay inside the grammar of the topic's level and, where possible, of the topics before it in
  `topics.json`. A single harder word is fine when its gloss explains it.
- Prefer `herunterladen`, `hochladen` and `aktualisieren` to `downloaden`, `uploaden` and
  `updaten`. Use `der Laptop`, `die E-Mail`, `die App`, `das Update`, `der Link`, `das Konto`,
  `das Passwort`.
- Check every gender, plural and participle that is not certain in [Duden](https://www.duden.de).
  Do not use a second gender that Duden allows (`das Link`) as a wrong option.
- Football sentences practise language. They state no facts about real matches and name no real
  people. Write scores as `2:1`.
- Explanations are short and say one thing. A learner reads them after every answer.
