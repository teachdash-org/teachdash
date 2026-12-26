# Proposal

## Clarifications

Research angles: one, how the reader's words differ from the stored strings and how to match
them. Conclusion (researcher-1): match each string as today; only if that fails, and only for
Markdown fields, match a second, "rendered" form made by a small linear inline reducer. No
dependency and no change of the word rule, the prompt or the cache key.

D1-D8 are decided by the main agent on the engineer's delegation, except D1, which is from the
issue. D9-D18 are decided by the change-orchestrator in the clarify phase on the engineer's
delegation. D9 makes D4 exact, D10 replaces the first half of D8, D17 makes D6 exact. D19-D26 are
decided by the change-orchestrator after spec-critic round 1; D19 replaces the block rule of D12.
D27-D29 answer the questions of the fix round (main agent, on the engineer's delegation).

- D1 (issue) A selection of words as the reader sees them is accepted when the rendered text of
  one stored string contains them. The check stays as strict as now for text that is not in the
  item or that the reader may not see.
- D2 Each stored string is checked as today first. Only when that fails, and only for the fields
  shown as Markdown (theory text, audio script, free-text and photo-answer prompt,
  voice-recording prompt and text), a second form is checked. So nothing accepted today is
  refused, and a field shown literally gets no second form.
- D3 The second form comes from a small linear inline reducer, without a new dependency (a new
  one is on the stop list): code blocks and formulas stay literal, code spans lose only their
  backticks, backslash escapes are resolved, entities are decoded with Spring's HtmlUtils plus
  `&apos;`, `*` and `_` go only when they are paired by the CommonMark rules (`2*3`,
  `snake_case` stay). Its cost is linear in the length of the string.
- D4 Links count as formatting: `[label](url)` becomes its label in the second form, so a link
  inside a word works. The address never adds words to the second form.
- D5 A selection and its context match within ONE form of ONE string, never a mix of the raw and
  the rendered form.
- D6 `translation/R1-S8` asks today that "café" and "unbreakable" are refused. That is the bug of
  this issue, so its THEN changes because the issue says so. It is named in "Decisions to check"
  under "Engineer must look". What stays refused gets its own negative cases, so the check does
  not get weaker: text of another string, a hidden solution or a gap's answer, a link address and
  an image address as a word of the rendered form, "snakecase" for `snake_case`, "23" for `2*3`.
- D7 The prompt, the prompt version, the cache key and `translateText.ts` do not change, so no
  `llmCheck` runs.
- D8 A word split by an image and rare HTML5 entity names stay refused; one line under
  "Not filed".
- D9 A link whose address starts with `http://` or `https://` becomes its label plus ONE SPACE;
  any other link becomes its label alone. Reason: `frontend/src/ui/translateText.ts` sends the
  hidden new-tab hint after a web link as a space, so `un[break](https://x.org)able` arrives as
  "unbreak able" and `[Anna](https://x.org)'s` as "Anna 's". The client is not changed (D7). The
  address and the link title never enter the second form.
- D10 An image becomes its alt text without a space, because the page shows exactly that
  (`contentMarkdown.ts`, `dropUnsafeLinksAndImages`). This costs nothing beyond the link rule,
  and dropping the alt text would refuse a block that holds an image and a split word. Rare
  HTML5 entity names stay refused (D8).
- D11 No length limit of its own for the second form: every field of D2 is stored with at most
  20,000 UTF-16 units (`@Size` in the payload records), so the page's 100,000 limit for Markdown
  cannot be reached and a check for it would be dead code. 20,000 is the upper bound of the work
  of one string, and an item has at most two such strings.
- D12 (its block rule is replaced by D19) Whatever the reducer does not surely understand stays as it is in the source, so the answer
  is the refusal of today. Named limits: reference links, HTML5 entity names outside HTML 4 plus
  `apos`. Emphasis is paired only inside one block; a new block starts at a blank line, at a line
  that starts with a block marker (heading, quote, list item, table row, thematic break, fence,
  `$$`), and at an unescaped `|` in a line. An indented code line (4 columns or more after a
  blank line, with no list open) stays literal. An address in `<...>` (autolink) and a formula
  stay literal.
- D13 A decoded entity and an escaped character are text and never markup: `&#42;a&#42;` and
  `\*a\*` stay with their asterisks, `\&eacute;` is not decoded. So everything is done in one
  pass, not by replacing one after the other.
- D14 Entities: `HtmlUtils.htmlUnescape` gets one matched entity at a time (`&name;`, at most 32
  characters), never the whole string, because its search for the `;` over a string of many `&`
  may be quadratic. Numeric entities by the CommonMark rule (up to 7 decimal or 6 hexadecimal
  digits, an invalid code point or zero becomes U+FFFD, code points above U+FFFF are right).
- D15 (the link title search: see D26) Cost: linear in the length of the string, with no recursion on the input and no regular
  expression over the whole string. A search for a closer that found none is remembered and not
  repeated (code span, formula, link title); the emphasis pairing keeps the lowest opener per
  kind, as CommonMark's algorithm does. Proof without a clock: the reducer reads its input
  through a `CharSequence`, the pairing step included (it reads the delimiter from the input),
  and a test passes one that counts `charAt`. For each hostile pattern the count at 20,000 units
  is at most 64 per unit, and at most 2.2 times the count at 10,000. The same test checks the
  output: a split word in a last paragraph after the hostile text is joined, so an empty or
  skipping reducer fails.
- D16 The second form is made only after no string matched in the first form, and only for the
  fields of D2 (chosen by item type and top-level key). The title is literal in the page and gets
  none.
- D17 `translation/R1-S8` keeps its other refusals; its "café" and "unbreakable" cases move, as
  accepted, to a new scenario, and S8 gets the new refusals of D6 in their place.
- D18 Every class of refusal of D6 and D12 is one named case in a negative scenario with the
  provider call count 0. The design has a table "what stays refused": class, scenario, reason.
  For D5: `un*break*able [home](https://zqaddress.example)` with the context "unbreakable
  zqaddress" is refused, while each word alone is accepted in its own form.
- D19 (replaces D12's block rule; F1, F2, F3, F6) The reducer is no block parser. It works on groups and has a closed list of shapes; a group of any other shape is copied unchanged, so the answer is today's. Neither splitting nor joining lines "in doubt" is safe: a wrong split of `*a` / `b*c*d` pairs the wrong asterisks and accepts "bcd". Only leaving the whole group unchanged is safe.
  - A group is a run of lines between blank lines. A line `#` to `######` plus a space, indented at most 3 spaces, is a block of its own and ends the group before it and starts a new one after it.
  - Shapes that are reduced:
    1. *Paragraph*: the first line is indented at most 3 spaces and no line starts with a block marker. One block, over its line breaks.
    2. *List*: marker lines, optionally after a paragraph's plain lines in the same group. Each marker line starts a block, and the plain lines after it continue that block. All markers are bullets (`-`, `*`, `+`), indented at most 3 spaces; or all are numbers with one delimiter and one indent of at most 3 spaces, the first number being 1 when plain lines stand before it. The text after the marker follows 1 to 4 spaces, is not empty and is plain.
    3. *Quote*: every line starts with `>`, and the text after it is a paragraph as in 1; a line with only `>` separates two blocks.
    4. *Table*: the first line is the header, the second the delimiter row, no line starts with another block marker, no line holds `\|`, and every line has as many cells as the delimiter row. Each cell is a block. Only here does `|` separate; elsewhere it is an ordinary character.
  - A group is copied unchanged when it holds a tab in a line's indent, a line whose text starts with `$$`, a line whose text starts like a reference definition (`[...]:`), or a line made only of `=`, `-`, `*`, `_`, `+`, `|`, `:` and spaces (a setext underline, a thematic break, a delimiter row that is not the second line of a table).
  - Fences: a line that starts at column 0 with three or more backticks or tildes, with no backtick in the rest of a backtick line and no `$$` line before it in its group, opens a fence. It ends the group before it, and everything is copied up to its closing line. Any other line that starts with three backticks or tildes after any mix of spaces, tabs, `>` and list markers makes the rest of the string literal, to its end.
- D20 (makes D9, D10 and D12 exact; F4) Closed list of inline link forms, everything else literal: `[label](address)`, `[label](address "title")` and the same with `!` before it. The label holds no bracket. The address is not empty and holds no white space, bracket of any kind (`(`, `)`, `<`, `>`) or backslash; an address that does not start with `http://` or `https://` holds no `&` either (an entity could spell the scheme). The title is in double quotes, on the same line, without `"` or backslash. The label and alt text are reduced on their own. When a block holds any other `](`, a `][`, or a `<` before a letter or a digit that is no address autolink (`<scheme:...>`), the WHOLE block is copied unchanged, because the page may hide part of it.
  Where the page adds no space after a web link (a label with nothing visible, an address `new URL` refuses), the reducer still adds it: this can only refuse.
- D21 (F5) A refusal case for the title: "unbreakable zqtitle" from `un*break*able [home](/a "zqtitle")`.
- D22 (F7) One named break per refusal class in tasks.md, and a multi-case test collects all its case failures (`assertAll`), so one run shows exactly which cases a break turns red.
- D23 (F8) `HTTP://` stands on the "unbreak able" link.
- D24 (F9) An absent or null Markdown field is skipped; a voice item without `text` and an audio item without `script` answer a word they lack with 400, not 500.
- D25 Price of D19 and D20, named as limits in the design (today's refusal for a split word in these places): nested lists indented 4 or more or mixing bullets and numbers, a list or heading inside a quote, setext headings, a table right under a paragraph line, everything after a code block inside a list or a quote, blocks with a reference link, with a link address holding brackets, or with `<tag>`-like text.
- D26 With D19 and D20 there is no bracket stack and no retried link search: a link form that fails ends the work on its block. D15's bound and test stay.
- D27 (answers Q1 of spec-writer-2; decided by the main agent on the engineer's delegation) A link label or an image alt text that holds a backtick or `$` is a link form outside the closed list of D20: the whole block is copied unchanged.
- D28 (its wording is replaced by D30) (answers Q2 of spec-writer-2; same) A group with a line that starts with `[` (at most 3 spaces before it) and has no `]` on that line is copied unchanged, so a reference definition with a label over two lines never enters the second form.
- D29 The two additions of spec-writer-2 stay: a table's lines are indented at most 3 spaces; `\r\n` and `\r` are line breaks. Both only refuse more.
- D30 (answers Q3 of spec-writer-2; replaces the wording of D28) The rule of D28 looks at the text of the line after its indent, `>` marks and list markers, and only an unescaped `]` counts. The same reading of the line start holds for the `[...]:` rule.

## Why

A reader selects words as the page shows them, but the backend compares them with the stored
Markdown. Where formatting, an entity or an escape splits a word (`**Anna**'s`,
`un*break*able`, `caf&eacute;`), translation is refused with `NOT_IN_ITEM` (issue #1153).

## What Changes

- Both translate endpoints also accept words as the reader sees them in the fields shown as
  Markdown, in the block shapes and link forms of D19 and D20. Everything accepted today stays
  accepted.
- `translation/R1-S8` changes: "café" and "unbreakable" from `caf&eacute; un*break*able` are
  accepted now; new refusals take their place.

Out of scope:

- The prompt, the prompt version, the cache key, the word rule and the frontend.
- The stored form already accepts words of a link address or of a formula's source; unchanged.
- Fields shown literally (titles, wordlist words, gap-fill segments and the rest).
- Not filed: a word split by a reference link or by a rare HTML5 entity name stays refused.
- A split word stays refused, as today, in the places of D25: nested lists indented 4 or more or
  mixing bullets and numbers, a list or heading inside a quote, setext headings, a table right
  under a paragraph line, everything after a code block inside a list or a quote, blocks with a
  reference link, with a link address holding brackets, or with `<tag>`-like text; also (D27, D28)
  blocks whose link label or alt text holds a backtick or `$`, and groups with a line whose text
  starts with `[` and has no unescaped `]` (D30).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `translation`: R1 accepts words of a string as stored or as rendered. Its Purpose keeps its
  scope ("only the item's own visible words reach the provider").

## Impact

Backend only, `com.teachdash.translation.domain`: a new reducer and the check in
`TranslationService`. No migration, no API shape change, no new dependency.
