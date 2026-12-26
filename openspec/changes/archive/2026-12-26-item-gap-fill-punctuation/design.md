# Design

## Context

`GapFillItemType.check` and `marks` both go through `gapResult`, which compares the accepted and the given answer with `AnswerText.sameNormalised`, that is `CourseNormalisation.normalise` on both sides. Word box, label pictures and vocabulary practice use the same normaliser. Behaviour: proposal and `specs/item-gap-fill/spec.md` (R3); decisions D1-D17 are in the proposal.

## Goals / Non-Goals

**Goals:** a per-item `ignorePunctuation` on `gap-fill`, with no change for items without it.

**Non-Goals:** the editor (#1074), other item types, re-checking stored answers.

## Decisions

### Payload

`GapFillPayload` gets a second component `Boolean ignorePunctuation` and keeps a one-argument constructor `this(segments, null)` (D14). The application's strict boolean configuration already turns a string or number into `INVALID_TYPE`, and the stored JSON drops `null` fields, so D1 needs no code of its own. Pass 2 checks that Jackson binds the canonical constructor (R3-S1, and the existing R1 and R2 tests). `studentView` is not touched (R3-S9).

### Normalisation

`CourseNormalisation` gets a public `normaliseIgnoringPunctuation(String)`. It and `normalise` share one private pipeline; the new step is inserted after the R5 rules and their NFC and before the trailing-punctuation and decimal steps, inside the existing `step()` wrapper, so it never empties a text. `normalise` keeps its behaviour (R3-S10).

The step is one linear pass over code points that replaces each ignored character with a space, judging each by its neighbours in the input of the step, and then collapses and strips spaces with the existing `spaces` function.

- Always replaced: `. , ; : ! ? … ¿ ¡ " ( ) [ ] { } ‚ ‹ › ‒ ―`. The quotes and dashes of answers R4 arrive here already as `"`, `'` and `-`.
- `'` and `-`: kept only with a letter, digit or combining mark on both sides; a digit here is any Unicode digit, as `Character.isDigit` (D17).
- Numbers (D5): `.` `,` `:` between two digits are kept; `-`, `.` or `-.` before a digit is kept when no letter, digit or `.` stands before it.
- "Digit" next to a number sign or separator means `0`-`9`, as in the decimal step of answers R4.
- Everything else is kept.

### Check and marks

`gapResult` chooses the entry point by `Boolean.TRUE.equals(payload.ignorePunctuation())`; `check` and `marks` pass it in. Read-time marks use the answer's snapshot, which copies the whole stored payload, so they follow the flag the answer was checked with (D12, R3-S9).

### Unchanged code

Copies keep the payload as stored (content-copy R1), import extractors build `{segments}` only, and the limits of R2 and of a given answer are not touched (D13).

## Migrations

None: `items.payload` and the answer's `item_snapshot` are jsonb.

## Dependencies

None.

## Risks / Trade-offs

- `dogs'` equals `dogs` and `'s` equals `s` on a flagged item (D4).
- A hyphen or a dash typed without spaces between two words counts as a hyphen: `Москва-столица` differs from `Москва — столица`.
- A number is protected only when its sign or separator is written directly at its digits. On a flagged item `,5` equals `5`, `- 5` equals `5`, `10 - 5` equals `10 5`, `‒5` (figure dash) equals `5`, and `−$5` equals `$5` (D5, accepted).
- A gap that drills commas loses its meaning when the teacher turns the flag on; the flag is off by default.
- Until #1074 an edit in the UI drops a flag set through the API (D15).
- No new logging: answers and payload text stay out of logs.
