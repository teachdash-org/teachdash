# Design

## Context

`TranslationService.requireInItem` cleans and splits each translatable string of the student
view and asks `containsInOrder` for the context words (the selection is already a contiguous run
of them). No Markdown or entity handling exists. The page renders some fields with markdown-it
(`frontend/src/ui/contentMarkdown.ts`: no raw HTML, no strikethrough, `$` and `$$` formulas),
and `translateText.ts` sends the text of one rendered block. See proposal.md for why.

## Goals / Non-Goals

**Goals:** accept the words the page shows in the common block shapes of Markdown fields; refuse
nothing accepted today; do bounded work on any stored text.

**Non-Goals:** a full Markdown renderer; a change of the client, the prompt, the cache key or
the word rule. The stored form already accepts words of a link address or of a formula's source;
it is out of scope and unchanged.

**Limits** (a split word there is refused, as today):

- nested lists indented 4 or more or mixing bullets and numbers, empty list items, a list or
  heading inside a quote, a quote line without `>`, setext headings;
- a quote right under a text line; a table with a row of fewer or more cells than the delimiter
  row; a numbered list whose markers have different indents (` 9.` and `10.`, nested numbers
  indented 3);
- a table right under a paragraph line, a `#` line not at the start of a run, a table with
  unequal indents or with a line that starts or ends with white space other than spaces;
- runs with a tab, `$$`, `]:` or a sign line (so also a table row of only dashes or empty cells);
- a fence sign that does not open a run at column 0, inline ones included: that run and the rest
  of the string; the lines after a closing fence up to the next blank line;
- blocks with a reference link, brackets in a link address, or a backtick, `$`, backslash or
  `<` in a link label or alt text, or a `](` or `][` that is shown as written (escaped, or in a
  code span);
- blocks with any `<` before a non-space, also escaped or in a code span: an autolink,
  `<tag>`-like text, `a<=b`;
- blocks with two or more `$`, so every block with a formula, and prices too: a split word in
  "Costs $5 and $10" is refused as before this change (D61);
- blocks with an entity name outside HTML 4 and `apos`, a code span with a space or line break
  at both ends, a `]` when the string holds `]:`, or a web link whose label shows no letter or
  digit or whose host is not dot-separated, not empty labels of ASCII letters, digits and `-`,
  the last starting with a letter and none holding `xn--`, with an optional port of at most four
  digits (so a Cyrillic domain, a `_`, a trailing dot, punycode, an IP number, a userinfo part
  or a five-digit port);
- blocks that start or end with U+2028, U+2029 or U+FEFF; a quote whose marks have different
  indents; a list with an item text of signs only; a heading line with `|` above a sign line.

## Decisions

### Two forms in `requireInItem`

1. As today: every translatable string, cleaned and split, against the context words.
2. Only when none matched: for the Markdown fields of the item's student view, chosen by item
   type and top-level key (`theory/text`, `audio/script`, `free-text/prompt`,
   `photo-answer/prompt`, `voice-recording/prompt` and `text`), render, then clean, split and
   match the same way.

Each form of each string is matched on its own; words of two forms or two strings are never put
together. The title is literal on the page and gets no second form. A new Markdown field must be
added to the list; a missed one only keeps today's refusal.

`script` and the voice-recording `text` are optional: an absent or null Markdown field is
skipped, so a word such an item lacks is answered with 400 `NOT_IN_ITEM`, not 500
(`translation/R1-S35`).

Alternatives: delete `*_` and backslashes between letters (accepts "snakecase" and "23"); replace
the raw match by the rendered one (a reducer bug would refuse what passes today); a Markdown
library (a new dependency, on the stop list).

### The reducer

A new class `RenderedText` in `translation.domain`, `String of(CharSequence source)`, with the
inline pass of a block in `InlineText` and the pairing in `Emphasis`; `MarkdownFields` holds the
list of Markdown fields. It is no
block parser. The unit is a *run*: it is reduced only when all its lines fit one shape, else it is
copied unchanged and the answer is today's. Lines are never split off a run, but for the headings
at its start. Splitting or joining lines in doubt is unsafe: each pairs marks that the page does
not pair. A decoded entity or an escaped character is output and is never read again.

**Terms.** The rules use only these.

| Term | Meaning |
| --- | --- |
| line break | `\r\n`, `\n` or `\r` |
| blank line | only spaces and tabs (not Java's `isBlank`) |
| white space | every character JavaScript's `\s` matches, so also U+00A0, U+3000 and U+FEFF (Java's `Character.isWhitespace` leaves out U+00A0) |
| run | the lines between blank lines |
| marker | a bullet `-`, `*`, `+`, or 1 to 9 digits with `.` or `)`, each followed by a space or the end of the line |
| plain line | after its leading spaces it does not start with `#`, `>` or a marker |
| heading line | at most 3 spaces, `#` to `######`, a space |
| sign line | made only of `=`, `-`, `*`, `_`, `+`, `\|`, `:` and spaces, and not blank |
| item text | 1 to 4 spaces after the marker, then text that is not empty and is plain |
| quote line | at most 3 spaces, `>`, an optional space, text |
| fence sign | three backticks or three tildes in a row, anywhere |
| closing line | at most 3 spaces, the character of the opening line at least as many times, then only spaces or tabs |
| cell | the line without outer spaces and without one outer `\|` at each end, split at every `\|` |
| delimiter cell | spaces, an optional `:`, one or more `-`, an optional `:`, spaces |

**1. Fence signs**, for a run that holds one:

- its first line starts with it at column 0 (for backticks: with no further backtick after that
  first row): copied up to and including the closing line and the rest of the closing line's run;
  when that rest holds a fence sign, or there is no closing line, to the end of the string;
- anywhere else: copied from the run's first line to the end of the string.

**2. Excluded runs.** A run that holds `$$`, `]:` or a tab is copied. These are plain searches. A
`$$` formula never spans a blank line in the client's rule.

**3. Headings.** While the first line of the run is a heading line, that line is a block of its
own and the remaining lines are judged as a run of their own. A heading line that holds `|` and
stands above a sign line is not split off: the page may read it as a table header.

**4. Shapes.** What is left is copied when it holds a sign line (in a quote line the text after
`>` counts) other than line 2 of a table, or fits no shape:

- *Paragraph*: line 1 is indented at most 3 spaces and every line is plain. One block, over its
  line breaks.
- *List*: plain lines, if any (line 1 indented at most 3 spaces), then marker lines (at most 3
  spaces, marker, item text), each followed by plain lines. All markers are bullets, or all are
  numbers with one delimiter and one indent, the first being 1 when plain lines stand before it.
  Each marker line starts a block. An item text of the characters of a sign line only is none: it
  is a thematic break, after which the next line need not continue the item.
- *Quote*: every line is a quote line, and all `>` have the same indent (after a list item, a
  line with another indent may start another quote). A line with nothing but spaces after `>` separates parts;
  each part is a paragraph. One block each.
- *Table*: line 1 is the header, line 2 the delimiter row (delimiter cells); every line is plain,
  indented at most 3 spaces, holds `|`, holds no `\|` and has as many cells as the delimiter row.
  All lines have the same indent, and no line, its outer spaces aside, starts or ends with white
  space. Each cell is a block. Only here does `|` separate.

**5. Inline, one left-to-right pass inside a block:**

- `\` before ASCII punctuation gives the punctuation;
- a code span (one or two backticks; longer rows never get here) loses its backticks, its
  content is literal. When its content starts and ends with a space or a line break, the block
  is copied: the page strips both, which can join the content to a word;
- `&name;` (at most 32 characters) goes to `HtmlUtils.htmlUnescape`, one entity at a time, with
  `apos` added; a numeric entity follows CommonMark (up to 7 decimal or 6 hexadecimal digits,
  zero or an invalid code point gives U+FFFD, supplementary code points kept). A name that
  `htmlUnescape` does not know copies the block: the page knows all HTML5 names, and some give a
  letter or an invisible character, which joins words;
- NUL is read as U+FFFD, as the page reads it;
- `*` and `_` runs are recorded as delimiters with CommonMark's flanking rules;
- links and images, a closed list: `[label](address)`, `[label](address "title")` and the same
  with `!` before it. The label (or alt text) holds no bracket, backtick, `$`, backslash or `<`.
  The address is not empty and holds no white space, control character (`\p{Cc}`), bracket of
  any kind (`(`, `)`, `<`, `>`) or backslash; an address that does not start with `http://` or `https://` (any case) holds no `&`
  either (an entity could spell the scheme). The title is in double quotes, on the same line,
  without `"` or backslash. A link gives its label, plus one space when the address starts with
  `http://` or `https://`; an image gives its alt text with no space. Label and alt text are
  reduced on their own. Address and title are dropped. The page shows no hint, so no space,
  after a web link whose label shows nothing or whose address the client's `new URL` refuses. So
  the block is copied unless the reduced label holds a visible letter or digit and the host is
  ASCII labels of letters, digits and `-`, the last one starting with a letter and none holding
  `xn--`, then an optional port of at most four digits, then the end or `/`, `?` or `#`. In the
  differential check's page (Node's `new URL`) a punycode host, an empty label and a non-ASCII
  host still make a link, so these three refusals only cost there; they stay, as a browser may
  refuse them.

A block is copied WHOLE when it holds:

- a `](` or a `][`, but for a `](` that the pass has read as part of a listed link form: the page
  may hide part of it;
- a `<` before anything but white space (a `<` at the end of the block is text): it may start an
  autolink, whose brackets the page hides (D60);
- two or more `$`, wherever they stand: the block may hold a formula, whose source the page does
  not show as words (D61). With fewer it holds none.

These are plain searches over the block: they count also after a backslash and inside a code
span. No autolink and no formula is read. A listed link form is the only thing understood. Where
the page shows the found text as written, the refusal is a price. When the whole string holds `]:`, any other `]`
copies its block too: a definition elsewhere turns `[x]` into a link, which changes what the
asterisks around it pair with and hides its brackets. A block that starts or ends (spaces aside)
with U+2028, U+2029 or U+FEFF is copied: the page trims them, and they are no space for the
flanking rules.

**6. Pairing** inside each block by CommonMark's delimiter-stack algorithm (rule of 3, lowest
opener per kind). Only paired delimiter characters are dropped. The output is built once at the
end, from the positions to drop and to replace.

### Bounded work

No recursion on the input, no regular expression over the whole string, no length limit of its
own (every Markdown field is stored with at most 20,000 units, and an item has at most two).
There is no bracket stack and no retried link search: a link form that fails ends the work on its
block.

| Search | Why it is linear |
| --- | --- |
| lines, runs, fences, headings, shapes | loops; each line is read a fixed number of times |
| code span closer | two lengths only; a failed search is remembered and not repeated (D69). The memory is needed because of an escaped backtick: it leaves an opener of one, while the closer search reads a run of two, so in a repeated ` \`` ` (with its space) every opener would fail |
| `](`, `][`, `<` and `$` in a block | one loop over the block |
| link label, address, title | each stops at the first character it may not hold; a failure ends the block |
| entity | stops at the first character it may not hold; a named one is at most 32 characters, a numeric one at most 7 digits |
| emphasis pairing | the lowest opener per kind; openers passed over are removed |
| output | built once; nothing is deleted from a growing buffer |

Proof without a clock (`translation/R1-S24`): the reducer reads its input only through `charAt`
and `length`, the searches and the pairing step included. The test passes a `CharSequence` that
counts `charAt` and adds the length of any `subSequence` or `toString`, and it asserts that no
`toString` and no `subSequence` of the whole source was taken. The count does not see work on the
reducer's own lists, or on a copy of the source made char by char; the table above and the review
cover both.

### Differential check

The hand-made cases do not end the search for a word the reducer makes up. In pass 2 the
reducer is compared with the page's own text over many generated strings (tasks 3.3). Uniform
random strings did not find tables after a list item, non-ASCII spaces or control characters, so
the check puts them among its fragments. It found the rules above for entity names, web links,
autolinks, NUL, quote indents, references, code span spaces, table headers, trimmed ends and
item text of signs. Its autolink rules are gone (D60). After D60 and D61 it runs again on the
final reducer, with a new seed and with autolinks that start with punctuation, `$` and `<` in
its alphabet; the target is no made-up word (D64).

### Access order

Unchanged: body, access, language rule, context against the item. A hidden part and a
teacher-only item give 404 in the item lookup, before any text is read; the existing proofs are
`parts/R8-S11` and `translation/R1-S13`. Both forms are made only from the item that the lookup
returned, so hidden solutions, gap answers and a hidden script are in neither.

### What stays refused

| Class | Scenario |
| --- | --- |
| words over two strings or out of order, hidden text, a link address, shown marks (`snake_case`, `2*3`) | R1-S8 |
| a field shown literally | R1-S20 |
| what the page shows as written: code, escaped text | R1-S21 |
| a formula, an autolink: their blocks are copied | R1-S21, S27 |
| a reference link, an unsupported entity name, two blocks, unpaired marks | R1-S22 |
| words from two forms | R1-S23 |
| a `\|` outside a table | R1-S27 |
| emphasis the page does not pair across lines or cells | R1-S28 |
| code blocks and display formulas around a heading, a table or a tab | R1-S29 |
| fence signs and what lies near a fence | R1-S30, S31 |
| a block with an unlisted link form | R1-S32 |
| words the differential check found the reducer making up | R1-S22 (`RenderedTextTest`) |
| what the page does not show: a definition, a link title | R1-S33, S34 |

The model, the cache key and the prompt get the request's selection and context only, never a
stored string or its rendered form, so a translation still holds only the selected words and no
new cache entry differs in kind from an old one (`translation/R2-S1`, unchanged).

Observability, teachers and languages: nothing is logged and no metric is added; access scoping
is unchanged; the scenarios cover `en` and `ru`. No migration.

## Decisions to check

- Engineer must look: size (D54). Four new classes, 1,163 lines, about 910 of them code, for
  this bug. A CommonMark library would replace most of it, but a new dependency is on the stop
  list, so the reducer stays; the PR is not split, as the reducer is one unit.
- Engineer must look: `translation/R1-S8` changes its THEN. "café" and "unbreakable" from
  `caf&eacute; un*break*able` were refused and are accepted now, because that is the bug of
  issue #1153. S8 gets new refusals in their place.
- Spec-critic round 2 (F10-F13) repeated classes of round 1. Root cause: the reducer split and
  judged pieces inside a run of lines. It is removed, not patched: the run is the unit (D31);
  only the headings at its start are split off (D39).
- Price: a fence right under a heading or a text line leaves the rest of the string literal.
- Spec writer's addition, undecided before and only refusing more: the sign-line rule reads a
  quote line after its `>` (else `> *a`, `> ===`, `> b*c*d` accepts "bcd").

## Risks / Trade-offs

- [The reducer differs from markdown-it] → it only drops or joins marks of one Markdown field of
  the student view, so no hidden text can enter; anything unsure stays literal.
- [Cost on hostile text] → "Bounded work", `R1-S24` and `R1-S25`.
- [A new Markdown field is not added to the list] → it is refused as today.
