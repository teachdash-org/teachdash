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
D27-D29 answer the questions of the fix round (main agent, on the engineer's delegation). D31-D38
are decided by the change-orchestrator on the main agent's proposal after spec-critic round 2, D39
by the main agent on the engineer's delegation; D39 wins over D37 where they differ. D40 is decided
by the main agent on the engineer's delegation, D41-D45 by the change-orchestrator. D49-D50 and
D57-D58 are decided by the change-orchestrator in the code phase, D51-D56 by the main agent on the
engineer's delegation. D46 and D48 are decided by the main agent, D46 on the engineer's delegation,
and D47 carries D46 out (change-orchestrator, tests phase). D59-D65 are decided by the main agent on
the engineer's delegation after the third slice review and spec-critic round 5, D66-D69 by the
change-orchestrator.

- D1 (issue) A selection of words as the reader sees them is accepted when the rendered text of
  one stored string contains them. The check stays as strict as now for text that is not in the
  item or that the reader may not see.
- D2 Each stored string is checked as today first. Only when that fails, and only for the fields
  shown as Markdown (theory text, audio script, free-text and photo-answer prompt,
  voice-recording prompt and text), a second form is checked. So nothing accepted today is
  refused, and a field shown literally gets no second form.
- D3 (the formula and search details: D61, D69) The second form comes from a small linear inline reducer, without a new dependency (a new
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
- D15 (the link title search: see D26; the formula search is gone, D61) Cost: linear in the length of the string, with no recursion on the input and no regular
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
- D19 (replaced by D31-D33 and D39, its fence rule included; replaces D12's block rule; F1, F2, F3, F6) The reducer is no block parser. It works on groups and has a closed list of shapes; a group of any other shape is copied unchanged, so the answer is today's. Neither splitting nor joining lines "in doubt" is safe: a wrong split of `*a` / `b*c*d` pairs the wrong asterisks and accepts "bcd". Only leaving the whole group unchanged is safe.
  - A group is a run of lines between blank lines. A line `#` to `######` plus a space, indented at most 3 spaces, is a block of its own and ends the group before it and starts a new one after it.
  - Shapes that are reduced:
    1. *Paragraph*: the first line is indented at most 3 spaces and no line starts with a block marker. One block, over its line breaks.
    2. *List*: marker lines, optionally after a paragraph's plain lines in the same group. Each marker line starts a block, and the plain lines after it continue that block. All markers are bullets (`-`, `*`, `+`), indented at most 3 spaces; or all are numbers with one delimiter and one indent of at most 3 spaces, the first number being 1 when plain lines stand before it. The text after the marker follows 1 to 4 spaces, is not empty and is plain.
    3. *Quote*: every line starts with `>`, and the text after it is a paragraph as in 1; a line with only `>` separates two blocks.
    4. *Table*: the first line is the header, the second the delimiter row, no line starts with another block marker, no line holds `\|`, and every line has as many cells as the delimiter row. Each cell is a block. Only here does `|` separate; elsewhere it is an ordinary character.
  - A group is copied unchanged when it holds a tab in a line's indent, a line whose text starts with `$$`, a line whose text starts like a reference definition (`[...]:`), or a line made only of `=`, `-`, `*`, `_`, `+`, `|`, `:` and spaces (a setext underline, a thematic break, a delimiter row that is not the second line of a table).
  - Fences: a line that starts at column 0 with three or more backticks or tildes, with no backtick in the rest of a backtick line and no `$$` line before it in its group, opens a fence. It ends the group before it, and everything is copied up to its closing line. Any other line that starts with three backticks or tildes after any mix of spaces, tabs, `>` and list markers makes the rest of the string literal, to its end.
- D20 (makes D9, D10 and D12 exact; F4; what it says of autolinks and of `<` is replaced by D60) Closed list of inline link forms, everything else literal: `[label](address)`, `[label](address "title")` and the same with `!` before it. The label holds no bracket. The address is not empty and holds no white space, bracket of any kind (`(`, `)`, `<`, `>`) or backslash; an address that does not start with `http://` or `https://` holds no `&` either (an entity could spell the scheme). The title is in double quotes, on the same line, without `"` or backslash. The label and alt text are reduced on their own. When a block holds any other `](`, a `][`, or a `<` before a letter or a digit that is no address autolink (`<scheme:...>`), the WHOLE block is copied unchanged, because the page may hide part of it.
  Where the page adds no space after a web link (a label with nothing visible, an address `new URL` refuses), the reducer still adds it: this can only refuse. (This last sentence is replaced by D51.)
- D21 (F5) A refusal case for the title: "unbreakable zqtitle" from `un*break*able [home](/a "zqtitle")`.
- D22 (F7) One named break per refusal class in tasks.md, and a multi-case test collects all its case failures (`assertAll`), so one run shows exactly which cases a break turns red.
- D23 (F8) `HTTP://` stands on the "unbreak able" link.
- D24 (F9) An absent or null Markdown field is skipped; a voice item without `text` and an audio item without `script` answer a word they lack with 400, not 500.
- D25 Price of D19 and D20, named as limits in the design (today's refusal for a split word in these places): nested lists indented 4 or more or mixing bullets and numbers, a list or heading inside a quote, setext headings, a table right under a paragraph line, everything after a code block inside a list or a quote, blocks with a reference link, with a link address holding brackets, or with `<tag>`-like text.
- D26 With D19 and D20 there is no bracket stack and no retried link search: a link form that fails ends the work on its block. D15's bound and test stay.
- D27 (answers Q1 of spec-writer-2; decided by the main agent on the engineer's delegation) A link label or an image alt text that holds a backtick or `$` is a link form outside the closed list of D20: the whole block is copied unchanged.
- D28 (replaced by D31 and D32) (answers Q2 of spec-writer-2; same) A group with a line that starts with `[` (at most 3 spaces before it) and has no `]` on that line is copied unchanged, so a reference definition with a label over two lines never enters the second form.
- D29 The two additions of spec-writer-2 stay: a table's lines are indented at most 3 spaces; `\r\n` and `\r` are line breaks. Both only refuse more.
- D30 (replaced by D31 and D32; answered Q3 of spec-writer-2) The rule of D28 looks at the text of the line after its indent, `>` marks and list markers, and only an unescaped `]` counts. The same reading of the line start holds for the `[...]:` rule.
- D31 (replaces D19 with its "group", its heading split and its fence rule; also D28 and D30) The unit is a *run*: the lines between blank lines. A run is reduced only when ALL its lines fit one shape of D33; otherwise the whole run is copied. Nothing is split off a run.
- D32 (its autolink rules are replaced by D60; D60 and D61 add two block rules) Whole-run exclusions are plain searches, with no reading of line starts. A run is copied when it holds, anywhere: `$$`; `]:` (every reference definition has it, also over two lines, in a quote or a list, or with `\]`); a tab; or a line made only of `=`, `-`, `*`, `_`, `+`, `|`, `:` and spaces (except line 2 of a table). A `$$` formula never spans a blank line in the client's rule, so the run is enough.
  Three backticks or three tildes in a row, anywhere in a run, are a *fence sign*:
  - when the FIRST line of the run starts with them at column 0 (and, for backticks, holds no further backtick after that first row of them), everything is copied up to and including the closing line AND the rest of the closing line's run. If that rest holds another fence sign, or there is no closing line, everything to the end of the string is copied;
  - in any other place, the run from its FIRST line and everything after it, to the end of the string, is copied.
- D33 The shapes, all on whole runs:
  1. *Heading*: the run is one line: at most 3 spaces, `#` to `######`, a space. One block.
  2. *Paragraph*: line 1 is indented at most 3 spaces, and every line is plain. One block, over its line breaks.
  3. *List*: as in D19, with plain lines allowed before the first marker and after each marker line.
  4. *Quote*: every line is at most 3 spaces, `>`, an optional space and text. Lines with nothing but spaces after `>` separate parts; each part is a paragraph by rule 2.
  5. *Table*: line 1 is the header, line 2 the delimiter row; every line, the header included, is plain, is indented at most 3 spaces, holds `|`, holds no `\|` and has as many cells as the delimiter row. Each cell is a block.
- D34 (F14) The design has ONE table of terms, and the rules use only these terms:
  - *line break*: `\r\n`, `\n` or `\r`; *blank line*: only spaces and tabs (not Java's `isBlank`);
  - *marker*: a bullet `-`, `*`, `+`, or 1 to 9 digits with `.` or `)`, each followed by a space or the end of the line;
  - *plain line*: after its leading spaces it does not start with `#`, `>` or a marker;
  - *item text*: 1 to 4 spaces after the marker, then text that is not empty and is plain;
  - *closing line* of a fence: at most 3 spaces, the same character at least as many times as in the opening line, then only spaces or tabs;
  - *cell*: the line without outer spaces and without one outer `|` at each end, split at every `|`; *delimiter cell*: spaces, an optional `:`, one or more `-`, an optional `:`, spaces.
- D35 (F13) The label or alt text also holds no backslash and no `<`.
- D36 What the simpler rule makes unnecessary goes: the "text of a line" reading, `$$…$$` in the inline pass, code spans with three or more backticks (so a closer search has two lengths only), and the cases and breaks that proved only them.
- D37 Price, added to D25: a heading with text right under it (no blank line), a text line right above a fence (then the rest of the string too), a run with a tab, `$$` or `]:`, and any line that starts with `#` outside a heading run. All give today's refusal.
- D38 (ends the search for single cases) In pass 2 the implementer runs one differential check, once per state of the reducer: a script in the scratchpad, nothing in the repo, fixed seed, about a minute. It builds many strings from fragments of every shape, exclusion, link form, emphasis, entity, escape and line break, and compares the Java reducer with the page's text (the repo's markdown-it with the rules of `frontend/src/ui/contentMarkdown.ts`, read by the rules of `translateText.ts`, the new-tab hint as a space). It reports every word of the second form that is neither a word of the stored form nor of the page's text. The target is none, and a found case is fixed and becomes a test case. It also reports, for information, how many strings were reduced per shape (each above zero, or the check proves nothing) and how many joined words of the page the reducer misses. Seed, counts and result go into the report and the PR block "Proofs".
- D39 (changes one point of D37; decided by the main agent on the engineer's delegation) A heading with text right under it is common in lessons, so it is not refused as a whole: when the FIRST line of a run is an ATX heading at column 0-3, that line is its own shape and the remaining lines are judged as a run of their own (again starting with a heading, if so). A heading line anywhere else in a run still makes the run copied. The bans on `$$`, `]:`, a tab and three backticks or tildes are checked on the whole run first, so F10 stays closed.
- D40 F15 to F19 are all fixed in one commit, F18 too (its fix is one phrase; no issue is filed).
  That ends the spec fixes. A rare form found later belongs to the differential check of pass 2,
  where it becomes a test case.
- D41 (autolinks are no longer read, D60; a formula neither, D61; the `<` rule is D60's) (F15) S32 asks for a word that only a wrong reading of the label would join:
  `![a\](zq) c*d*e` and `[<ab:](q)> c*d*e`, both with "cde". So that the answer does not depend on
  the implementer, the rule of step 5 is a plain search over the block: every `](`, `][` or `<`
  before a letter or digit counts, also after a backslash and inside a code span, a formula or an
  autolink, unless the pass has read that `](` as part of a listed link form, or that `<` as the
  start of an address autolink. The page shows "cde" joined here; the refusal is a price, as in D25.
- D42 (F16) All lines of a table have the same indent.
- D43 (F17, F18) New term *white space*: every character JavaScript's `\s` matches, so also U+00A0,
  U+3000 and U+FEFF (Java's `Character.isWhitespace` leaves out U+00A0). A table line that, its
  outer spaces aside, starts or ends with white space is copied with its run. A link address holds
  no white space and no control character (`\p{Cc}`).
- D44 The two additions of spec-writer 3 stay, both only refuse more: the sign-line rule reads a
  quote line after its `>`; a sign line after peeled headings copies the rest and leaves the
  headings reduced.
- D45 The differential check (D38) also puts tables after a list item, and non-ASCII spaces and
  control characters into its fragments, because random strings without them did not find F16 to
  F18.
- D46 `](` inside a code span or a formula: no spec change and no follow-up issue ("Not filed");
  one case in the S32 test if it fits without a new scenario.
- D47 (carries out D46) The S32 test gets a sixth item, a code span that holds `](` followed by
  `c*d*e`, asked with "cde" and refused; its break is a line of tasks 3.4. The spec already states
  the rule.
- D48 The count test also asserts that the reducer took no `toString` and no `subSequence` of the
  whole source, and that the 10,000 output holds "unbreakable". A copy made char by char is not
  seen; the reviewers check by reading that the reducer works on its input in place.
- D49 Two implementer slices on one tree, one after the other: the first writes the code and runs
  the differential check (3.1-3.3), the second runs all breaks of 3.4 on that final reducer. The
  slice review comes after both.
- D50 A test case for a word that the differential check finds goes into its own commit after the
  code commit, with files under `backend/src/test/` only (plus `tasks.md` and `design.md`), so the
  tests gate can be requested again for exactly that range. Existing assertions stay as approved.
- D51 (replaces the last sentence of D20) The page adds no space after a web link whose label shows
  nothing or whose address `new URL` refuses, so the code copies such a block. The spec says what
  the code does: the AND of S16 and every other general AND that such a rule made too wide.
- D52 S19 "snake case", "p q r" and "2 3" turn red only under one more break (Markdown fields
  matched in neither form), which was run. It is a line of tasks 3.4.
- D53 The test cases found by the differential check change tests after the approved tests gate;
  they go by D50 (the gate is requested again).
- D54 Size: four new classes, 1,248 lines, about 980 of them code. A CommonMark library would
  replace most of it, but a new dependency is on the stop list, so the reducer stays. The engineer
  sees this first under "Engineer must look". The PR is not split: the reducer is one unit.
- D55 The slice review also asks which rules, branches or classes can go without accepting a wrong
  word or losing a common case (paragraph, heading, list item, quote, table cell, link). Simplify
  only where the gain is clear and the differential check still ends at 0.
- D56 A split word in a block with a web link to a host that is not plain ASCII (for example a
  Cyrillic domain) stays refused: a named limit.
- D57 (on one point replaced by D67) The spec text changes after its approval, so the spec gate is requested again for exactly
  that commit, with a small `spec-critic` round on the diff, beside the slice review and before the
  fix round.
- D58 (extended by D65 and D66) The tests re-request covers 82e294927..12e4ca933 (tests, tasks
  and design only). The spec commit stands outside that range.
- D59 All nine findings (F4-F7 of the third slice review, F21-F25 of spec-critic round 5) are fixed
  in this PR in one round, so that each gate is asked again only once.
- D60 (replaces the autolink rules of D20, D32 and D41 and of the differential check) A block that
  holds a `<` before anything but white space is copied, also after a backslash and in a code span;
  a `<` at the end of the block is text. Autolinks are no longer read.
- D61 A block that holds two or more `$`, wherever they stand, is copied; the formula parser goes.
  Price, a named limit: a split word in a block such as "Costs $5 and $10" is refused as before.
  The run rule for `$$` stays.
- D62 One test case per guard of the web address and the label, each proven able to fail.
- D63 The spec text says what the code does after D60: there is no autolink rule any more.
- D64 The differential check runs again on the final reducer, with a new seed and with autolinks
  that start with punctuation, `$` and `<` in its alphabet. Target 0.
- D65 The tests re-request holds every test, tasks and design edit since the tests gate, as far as
  the script allows.
- D66 (carries out D65) Requests, oldest first: 82e294927..12e4ca933; 62661f6ea..ccc1ee6dc; the
  document commit of this fix round; the last commits of its implementation (tests, tasks, design).
  The design and tasks lines inside 2bf3f073d cannot be in one, as that commit holds production
  code; they are read at the code gate. The two requests with a test change get a review each.
- D67 (replaces D57 on one point) The spec gate is requested once, after the fix round, with a
  critic round that read the head.
- D68 Order: spec text first, then code, tests last.
- D69 The formula search was the break of S24. The search still remembered is the one for a code
  span closer; it is needed, as after an escaped backtick every opener of the pattern ` \`` ` (with its space)
  fails. The pattern joins the hostile patterns and the "Cost" break forgets the failed search.

## Why

A reader selects words as the page shows them, but the backend compares them with the stored
Markdown. Where formatting, an entity or an escape splits a word (`**Anna**'s`,
`un*break*able`, `caf&eacute;`), translation is refused with `NOT_IN_ITEM` (issue #1153).

## What Changes

- Both translate endpoints also accept words as the reader sees them in the fields shown as
  Markdown, in the block shapes of D33 and D39 and the link forms of D20 and D35, but for the
  forms of D51, whose text on the page is not surely known, and the blocks of D60 and D61 (a `<`
  before a non-space, two or more `$`). Everything accepted today stays accepted.
- `translation/R1-S8` changes: "café" and "unbreakable" from `caf&eacute; un*break*able` are
  accepted now; new refusals take their place.

Out of scope:

- The prompt, the prompt version, the cache key, the word rule and the frontend.
- The stored form already accepts words of a link address or of a formula's source; unchanged.
- Fields shown literally (titles, wordlist words, gap-fill segments and the rest).
- Not filed: a word split by a reference link or by a rare HTML5 entity name stays refused.
- A split word stays refused, as today, in the places of D25 and D37 (D39), D51, D56, D60 and
  D61: the full list is "Limits" in design.md.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `translation`: R1 accepts words of a string as stored or as rendered. Its Purpose keeps its
  scope ("only the item's own visible words reach the provider").

## Impact

Backend only, `com.teachdash.translation.domain`: a new reducer (`RenderedText`, `InlineText`,
`Emphasis`), the list of Markdown fields (`MarkdownFields`) and the check in `TranslationService`.
No migration, no API shape change, no new dependency.
