# Design: import-extract-types

## Context

`content-import` R6-R8 (#440) give the endpoint, the `ItemExtractor` interface and registry,
the answer parser, the one retry, the item validator and the error codes. An extractor is a
bean with `type`, `hasAnswers`, `answerSchema`, `promptText` and `payload(JsonNode)`; an empty
`payload` result is a rejected answer. Only `theory` exists. See proposal.md for the decisions.

## Goals / Non-Goals

**Goals:** six extractor beans, each `hasAnswers` true, in `imports/domain/extract`.

**Non-Goals:** any change of the mechanism, endpoint, item types or settings; the answer parser gets
one setting (below) and no other change.

## Decisions

### Answer to payload

| Type | `item` of the answer | `payload` |
| --- | --- | --- |
| `gap-fill` | `pieces`: `{text}` or `{answers[]}` | `segments`: `{type "text", text}`, `{type "gap", answers}` |
| `gap-fill-word-box` | `pieces`: `{text}` or `{answer}`; `extraWords[]` | `segments` with `{type "gap", answer}`; `extraWords` if not empty |
| `dropdown` | `pieces`: `{text}` or `{options[], correct "<string>"}` | `segments` with `{type "gap", options, correct <0-based index of the first equal option>}` |
| `test` | `questions[{text, options[{text, correct}]}]` | the same; `multiple: true` if more than one option is correct |
| `true-false` | `allowNotStated`, `statements[{text, answer}]` | the same; `allowNotStated: true` if the flag or any answer is `not-stated`, else no key |
| `matching` | `pairs[{left, right}]` | the same |

An omitted `multiple`, `allowNotStated` or `extraWords` is the stored default: the item types
read a missing value as false or as no words.

The mapper copies strings as they are. It checks only shape and types (strings are strings,
booleans are booleans) and the three refusals of clarification 3 and 7; every limit stays in
the item validator, so no number is repeated in the mappers.

### One small helper per family

The gap family shares one helper: it walks `pieces`, checks that a piece has exactly one of
`text` and the gap key of the type, joins and drops texts, and asks the type to map a gap
piece. A key of another piece kind (`text`, `answers`, `answer`, `options`, `correct`) is a
wrong shape; all other unknown keys are ignored, as R7-S8 does. The list family shares one helper that maps an
array of objects and fails the whole answer on the first bad entry. Alternative: one generic
schema-driven mapper; rejected, six short classes are easier to read.

### A repeated key

The shared `ExtractionAnswerParser` refuses an answer in which one JSON object has the same key
twice, at any depth, as an unreadable answer (Jackson's `FAIL_ON_READING_DUP_TREE_KEY`): two
calls, then `EXTRACTION_INVALID`. Before, the last value won and text was lost silently, against
clarification 4. The same key in sibling objects is fine. The parser is shared, so this holds for
`theory` and for `empty` and `other_type` answers too: it refuses before it reads `status`. R7's
sentence already rejects an unreadable answer, so no requirement is modified. Alternative: a check
in each extractor; rejected, it sees the tree only after the earlier value is gone.

### Failures

| Failure | Provider calls | Code |
| --- | --- | --- |
| not parseable (also cut, or a repeated key), wrong shape, `answerSource` missing, forbidden character | 2 | `EXTRACTION_INVALID` |
| `test` question without a correct option, `correct` naming no option (also empty `options` in `test` and `dropdown`), unknown true-false answer | 2 | `EXTRACTION_INVALID` |
| anything the item validator refuses (limits, repeats, blanks, no gap, empty `pieces`, `questions`, `statements`, `pairs`) | 1 | `EXTRACTION_INVALID` |
| `status` `empty` | 1 | `NOTHING_RECOGNISED` |
| `status` `other_type` | 1 | `NOT_THIS_TYPE` |

Provider and limit errors pass through as in R8.

### Long texts and long exercises

- A text of more than 500 characters between two gaps is not split: two text segments in a
  row are refused by all three gap types, and a gap cannot be invented between them. The
  teacher gets `EXTRACTION_INVALID` and marks a smaller region.
- `extract-max-output-tokens` stays 4000. A long exercise (a long Cyrillic `test` is the
  likely case, not measured) is cut, asked twice and ends in `EXTRACTION_INVALID`; the
  teacher marks a smaller region.

### Prompts

One line of the shared system text changes from `Use "page" when the page prints the answers
and "suggested" when you propose them.` to:

> Use "page" only when the page prints the solution of every part (which word fills which gap, which option is correct, which entries pair), and "suggested" when you propose any of it; words merely printed to choose from are not a solution.

No R6-R8 sentence or scenario pins the old line, and `theory` ignores `answerSource`.

`promptText` of each type holds these sentences (R9-S4, R10-S4 read parts of them):

- Both families: `Never write the exercise number, the instruction line, a printed answer key or a mark that shows the answer (a tick, bold print, a filled-in blank) into any text, option, statement or pair.`
- Gap family: `Make one gap for every blank mark, such as ____ or ..., and leave no underscores or dots of the blank in the text. Keep a hint printed in brackets in the text. Keep sentence numbers and line breaks. Give each answer in the form that fits the sentence. A filled-in blank is a gap with that answer.`
- `gap-fill` also: `Keep a printed word box as text.`
- Word box also: `Leave the word box out of the text. "extraWords" are the words of the box that fill no gap, [] when there are none. Answer "other_type" when the words of the box must change their form.`
- Dropdown also: `"correct" is one of the gap's "options", copied exactly. A choice printed in the line, such as go/goes or (go / goes), is not a hint: make it a gap with those options and remove it from the text.`
- List family: `Leave out item numbers, option letters and a reading passage. Keep the order of the page.`
- `test` also: `Mark every correct option with "correct": true. One exception to the rule above: when the questions are just options under one shared instruction, the "text" of each question is that instruction line.`
- `true-false` also: `"answer" is "true", "false" or "not-stated", in these English words whatever the language of the page. Set "allowNotStated" to true when the page offers a third choice such as not stated.`
- `matching` also: `Answer "other_type" when the pairs are not one to one: an entry has no partner or is used twice.`

No language is named; language names come from the course as before (R7-S2).

### Existing scenarios

R6-S5 already proves `UNKNOWN_TYPE` for a type without an extractor (`video`), so it is not
repeated. R8-S1 and R7-S11 only compare the list with the registered beans, so they do not
show that the six exist: R9-S4 and R10-S4 do. None of them changes.

### Backend checklist

- Malformed or repeated input: R9-S5, S6, S9 and R10-S5, S6, S9; a repeated key in the answer:
  R9-S5 (also `theory`) and R10-S5. No new request field or flag.
- Saved answers of an item whose flag changes later, copying, homework, results, the
  student's response: not applicable, this change stores nothing; a saved draft is an
  ordinary item of its type.
- Limits: those of the item types and the output token limit; rate limits are R8's.
- Logs: the mappers log nothing and throw no exception with content; R8-S7 covers the path,
  which is unchanged.
- Foreign teacher: the endpoint is unchanged (R6-S3); the type list holds no teacher data.

No Flyway migration and no new dependency.

## Risks / Trade-offs

- [A model matches an unsolved exercise row by row, or names a wrong key] → `answerSource`
  `suggested` warns the teacher, who checks the draft before saving; CI cannot measure it.
- [One bad exercise part fails the whole draft] → nothing is lost silently; the teacher marks
  a smaller region.
- [The model leaves underscores or moves a bracket hint] → only the prompt asks; the teacher
  edits the draft.
