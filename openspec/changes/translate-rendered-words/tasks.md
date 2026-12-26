# Tasks

## 1. Failing tests

- [ ] 1.1 Add `translation/domain/RenderedText` with `static String of(CharSequence source)` as a
  `STUB` that returns the string unchanged; it is not wired into the service. Verify:
  `./gradlew compileTestJava` passes.
- [ ] 1.2 Add `translation/api/TranslationRenderedWordsTest` with one HTTP test per scenario
  `translation/R1-S14` to `R1-S23` and `R1-S25` to `R1-S35`, each `@DisplayName` starting with its
  ID; refused words are seeded in the cache and the provider call count is checked. A test with
  several cases collects all case failures (`assertAll`), so one run shows exactly which cases a
  break turns red. Verify: S14-S18, S23 (at "unbreakable"), S25 (at the joined word) and S26
  fail on an assertion in the THEN step; S19-S22 and S27-S35 pass (negative and "stays accepted"
  cases, proven in 3.3).
- [ ] 1.3 Add `translation/domain/RenderedTextTest` for `translation/R1-S24` with the counting
  `CharSequence` and the hostile patterns: backtick runs of growing length, `$a `, `$$ `, `[`,
  `[](`, `[a](x "`, `![`, `<`, `*a `, `a* `, `_a `, `*a_ `, `&`, `&#`, `\`, `|`, `- ` lines,
  `> ` lines, `<a `, `](`, table rows
  after a header and a delimiter row. No line of a pattern starts with three backticks or
  tildes, which would make the last paragraph literal. Verify: it
  fails on the missing "unbreakable".
- [ ] 1.4 Change `TranslationSelectionTest.aContextThatIsNotInOneStringOfTheItemIsRefused` to the
  new `translation/R1-S8`: the "café" and "unbreakable" refusals and the "un break able" case
  leave it (covered by S15, S14 and S19), the new items and cases enter. Verify: it passes with
  the stub (proven able to fail in 3.3).

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Implementation (backend)

- [ ] 3.1 Write `RenderedText` as the design says (groups, shapes, fences, inline pass, pairing, one output) and
  remove the `STUB` mark. Verify: `RenderedTextTest` passes.
- [ ] 3.2 Add the second form to `TranslationService.requireInItem` for the Markdown fields by
  item type and top-level key, only after no stored string matched; update the comments that
  describe the match. Verify: `TranslationRenderedWordsTest` and `TranslationSelectionTest`
  pass, `HiddenPartTranslationTest` and `TeacherOnlyTranslationTest` pass unchanged.
- [ ] 3.3 Prove each negative case can fail: apply the break, see exactly the named cases fail
  (multi-case tests use `assertAll`), restore, and record break and failure. Cases not named
  stay green because their text does not reach the broken rule.
  - Another string: match the words of all strings joined into one list. Red: S8's two
    statements.
  - Hidden text: build the second form from the stored payload of every item type instead of the
    student view. Red: S8's hidden script and gap answer.
  - Addresses: append every link and image address after its block's text. Red: S8
    "zqaddress" and "zqimage", S23's third step.
  - Underscore: drop every `_`. Red: S8 "snakecase", S22 "underscore".
  - Digits: drop an unpaired `*` between two digits. Red: S8 "23".
  - Lone asterisk: drop every unpaired `*`. Red: S22 "lone", and the cases that rest on an
    unpaired `*`: S8 "23", S22 "anks" and "sted", S28 first "unbreak", "bcd", "ped" and "anks"
    (the setext group is copied).
  - S19: check Markdown fields only in the rendered form.
  - S20: render every translatable string, the title included.
  - Code span: reduce its content as text. Red: S21 "codex", S27 "unbreakable".
  - Fence: reduce the lines of a column-0 fence. Red: S21 "fenced"; S30 and S31 are literal
    from their first fence line.
  - Indent: drop the first-line indent condition of a paragraph. Red: S21 "indent", S29
    "unbreakable"; a table keeps its own condition.
  - Formula: treat `$` as an ordinary character and drop the `$$` line rule. Red: S21
    "formula" and "display", S27 "abc".
  - Autolink: reduce inside `<scheme:...>`. Red: S21 "autolink".
  - Escape: let an escaped character be a delimiter. Red: S21 "escaped".
  - Entity: let a decoded `*` be a delimiter. Red: S21 "entity".
  - Escaped `&`: resolve escapes first and decode entities in a second pass. Red: S21 "naïve".
  - Blank line: do not reset the pairing at a blank line (shapes are still judged per group).
    Red: S22 "anks", S28 "anks"; S24 may also fail.
  - CRLF: split lines at `\n` only. Red: S28 "anks"; S22 has `\n` breaks.
  - List item: join a marker line with the lines before it. Red: S22 "sted"; S26's lists keep
    their pairs inside one line.
  - Reference link: render `[x][y]` as `x` instead of copying the block. Red: S22 "reference".
  - Entity names: add `zcaron` to the names (red: S22 "koža"); accept an entity without `;`
    (red: S22 "rosé").
  - Two forms: put the words of the rendered form, followed by the stored ones, into one list.
    Red: S23's third step.
  - Cost: make the code span search forget that it found no closer. Red: S24.
  - Pipe: end a block at every `|`. Red: S27 "unbreakable" and "abc"; table cells are split
    already.
  - Heading: join a heading line with the lines after it. Red: S28 first "unbreak", S29
    "unbreakable"; the setext item has no `#` line.
  - Setext: take `=` out of the copied-line rule. Red: S28 second "unbreak"; no other item has
    a `===` line.
  - Line break: end a paragraph block at each line break. Red: S28 "bcd" (and S26 "breaking");
    the other S28 items have their marks already apart.
  - Cells: make a table row one block. Red: S28 "ped"; S26's cell has one column.
  - Indented table: drop the indent condition of the table shape. Red: S29 "abc".
  - List fence: treat a fence after a list marker as a fence that the next column-0 fence line
    closes. Red: S30; S31 has no list marker.
  - Quote fence: the same for a fence after `>`. Red: S31; S30 has no `>`.
  - Unlisted link form: copy only the form and reduce the rest of its block. Red: S32 "unbreakable".
  - Definition: drop the reference definition rule. Red: S33 "zqaddress", "unbreakable" and
    "zqquoted"; the other items have no `[...]:` line.
  - Definition line start: read the `[...]:` rule only after the indent. Red: S33 "zqquoted";
    the first item's definition has no marker.
  - Two-line label: drop the rule for a `[` line without `]`. Red: S33 "zqsecond", "zqthird",
    "zqfourth" and "zqfifth"; the other items have a one-line label.
  - Label line start: read that rule only after the indent. Red: S33 "zqthird" and "zqfourth";
    "zqsecond" and "zqfifth" have no `>` or list marker.
  - Escaped bracket: let an escaped `]` count. Red: S33 "zqfifth"; no other label holds `\]`.
  - Label: treat a label with a backtick or `$` as a listed link form. Red: S32 "bc"; S32's
    other item has a plain label.
  - Title: append every link title after its block's text. Red: S34; S16's words stay in order.
  - Optional field: render `script` and `text` without the null check. Red: S35 (500).
- [ ] 3.4 Run `scripts/full-build` once and `scripts/check-scenario-coverage.sh`. Verify: both
  exit 0.

## Workflow follow-up

- Code review gate.
- Archive in the same PR; the `translation` Purpose does not change.
- Mark the PR ready for the final code owner review. "Decisions to check" names the changed
  `translation/R1-S8` under "Engineer must look". No `llmCheck`: prompt and key are unchanged.
