# Tasks

## 1. Failing tests

- [x] 1.1 Add `translation/domain/RenderedText` with `static String of(CharSequence source)` as a
  `STUB` that returns the string unchanged; it is not wired into the service. Verify:
  `./gradlew compileTestJava` passes.
- [x] 1.2 Add `translation/api/TranslationRenderedWordsTest` with one HTTP test per scenario
  `translation/R1-S14` to `R1-S23` and `R1-S25` to `R1-S35`, each `@DisplayName` starting with its
  ID; refused words are seeded in the cache and the provider call count is checked. A test with
  several cases collects all case failures (`assertAll`), so one run shows exactly which cases a
  break turns red. Verify: S14-S18, S23 (at "unbreakable"), S25 (at the joined word), S26 and
  S31 (at "reading") fail on an assertion in the THEN step; S19-S22, S27-S30 and S32-S35 pass (negative and "stays accepted"
  cases, proven in 3.4).
- [x] 1.3 Add `translation/domain/RenderedTextTest` for `translation/R1-S24` with the counting
  `CharSequence` and the hostile patterns: rows of one and of two backticks, rows of ` \`` ` (with
  its space, D69), `$a `, `$$ `, `[`,
  `[](`, `[a](x "`, `![`, `<`, `*a `, `a* `, `_a `, `*a_ `, `&`, `&#`, `\`, `|`, `# ` lines,
  `- ` lines, `> ` lines, `<a `, `](`, table rows after a header and a delimiter row. No pattern
  holds three backticks or tildes anywhere, which would make the last paragraph literal. Verify:
  it fails on the missing "unbreakable".
- [x] 1.4 Change `TranslationSelectionTest.aContextThatIsNotInOneStringOfTheItemIsRefused` to the
  new `translation/R1-S8`: the "café" and "unbreakable" refusals and the "un break able" case
  leave it (covered by S15, S14 and S19), the new items and cases enter. Verify: it passes with
  the stub (proven able to fail in 3.4).

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Implementation (backend)

- [x] 3.1 Write `RenderedText` as the design says (runs, fence signs, headings, shapes, inline pass, pairing, one output) and
  remove the `STUB` mark. Verify: `RenderedTextTest` passes.
- [x] 3.2 Add the second form to `TranslationService.requireInItem` for the Markdown fields by
  item type and top-level key, only after no stored string matched; update the comments that
  describe the match. Verify: `TranslationRenderedWordsTest` and `TranslationSelectionTest`
  pass, `HiddenPartTranslationTest` and `TeacherOnlyTranslationTest` pass unchanged.
- [x] 3.3 Differential check (D38), once per state of the reducer: a script in the scratchpad,
  nothing in the repo, fixed seed, about a minute. It builds many strings from fragments of every
  shape, exclusion, link form, emphasis, entity, escape and line break, with tables after a list
  item, non-ASCII spaces, control characters and autolinks that start with punctuation, `$` and
  `<` among them (D64; on the final reducer with a new seed), and compares the Java
  reducer with the page's text (the repo's markdown-it with the rules of
  `frontend/src/ui/contentMarkdown.ts`, read by the rules of `translateText.ts`, the new-tab hint
  as a space). It reports every word of the rendered form that is neither a word of the stored
  form nor of the page's text, and for information the strings reduced per shape and the joined
  words of the page that the reducer misses. Fix each found word and add it as a test case.
  Verify: no such word, every shape count above zero; seed, counts and result are in the report
  and the PR block "Proofs".
- [x] 3.4 Prove each negative case can fail: apply the break, see the named cases fail (multi-case
  tests use `assertAll`), restore, and record break and failure.
  - Another string: match the words of all strings joined into one list. Red: S8's two
    statements.
  - Hidden text: build the second form from every string of the stored payload of every item type
    instead of the student view. Red: S8's hidden script (student and teacher) and gap answer, S20
    "words" and "segment", S9.
  - Any context: the match accepts any context. Red: S8 "wrong order" and "extra word", S25
    "zqmissing" (and every other refusal).
  - Addresses: append every link and image address after its block's text. Red: S8
    "zqaddress" and "zqimage", S23's third step.
  - Underscore: drop every `_`. Red: S8 "snakecase", S22 "underscore".
  - Digits: drop an unpaired `*` between two digits. Red: S8 "23".
  - Lone asterisk: drop every unpaired `*`. Red: S8 "23", S22 "anks", "sted" and "lone", S28
    first "unbreak", "bcd" (the one without `|-`), "ped" and "anks", and the found word "ba"
    (NUL).
  - S19: check Markdown fields only in the rendered form. Red: S23 "zqaddress" (S19 stays
    green: its string holds two `$`, so its rendered form is the stored text; the next break
    proves all four of its words).
  - S19: match Markdown fields in neither form. Red: S19 "snake case", "p q r", "2 3" (and
    "un break able", with the other accepted cases).
  - S20: render every translatable string, the title included.
  - Code span: reduce its content as text. Red: S21 "codex", S27 "unbreakable".
  - Column-0 fence: ignore a fence sign at column 0. Red: S21 "fenced", S31 "undergo" and
    "unfolded" ("untied" stays: its indented sign is off column 0; see "Closing indent").
  - Fence sign place: look for it only at the start of a line (after spaces, `>` and markers) and
    copy from that line. Red: S30's paragraph.
  - Fence off column 0: let the next column-0 fence line close it. Red: S30's list item, S31
    "unbreakable".
  - Closing run: judge the lines after a closing line. Red: S31 "undergo".
  - Second fence: ignore a fence sign after a closing line. Red: S31 "unfolded".
  - Closing indent: accept a closing line with any indent. Red: S31 "untied".
  - Indent: drop the first-line indent condition of a paragraph. Red: S21 "indent", S29
    "unbreakable".
  - Tab: drop the tab search. Red: S29 "unmasked".
  - Display formula: split a heading line off wherever it stands and search `$$` in each piece.
    Red: S29 "unmended".
  - Formula: do not copy a block with two or more `$`, and drop the `$$` search. Red: S21
    "formula" and "display", S27 "abc".
  - Autolink: do not copy a block with a `<` before anything but white space. Red: S21
    "autolink", the found words with an autolink, and the found word of an email autolink that
    starts with punctuation (F4 of the slice review).
  - Escape: let an escaped `*` or `_` be a delimiter, its flanking read without the backslash.
    Red: S21 "escaped".
  - Entity: let a decoded `*` be a delimiter. Red: S21 "entity".
  - Escaped `&`: resolve escapes first and decode entities in a second pass. Red: S21 "naïve".
  - Blank line: do not reset the pairing at a blank line (shapes are still judged per run).
    Red: S22 "anks", S28 "anks"; S24 and S25 may also fail.
  - Line breaks: split lines at `\n` only. Red: S28 "anks".
  - List item: join a marker line with the lines before it. Red: S22 "sted".
  - Reference link: render `[x][y]` as `x` instead of copying the block, and drop the rule for a
    `]` in a string that holds `]:`. Red: S22 "reference" and the found word "reference defined
    elsewhere".
  - Entity names: add `zcaron` to the names (red: S22 "koža"); accept an entity without `;`
    (red: S22 "rosé").
  - Two forms: put the words of the rendered form, followed by the stored ones, into one list.
    Red: S23's third step, S8 "zqaddress" and "zqimage", S34.
  - Cost: forget that a code span closer was not found. Red: S24, pattern ` \`` ` (with its
    space; added to `HostilePatterns`, D69: every opener of one backtick then searches to the end
    of the block).
  - Pipe: end a block at every `|`. Red: S27 "unbreakable" and "abc".
  - Heading: join a heading line with the lines after it. Red: S28 first "unbreak", S29
    "unbreakable".
  - Heading elsewhere: let a `#` line be plain. Red: S28 "uses".
  - Setext: take `=` out of the sign line. Red: S28 second "unbreak" and "artz".
  - Quoted sign line: read the sign line only on the whole line. Red: S28 "artz".
  - Table pipe: do not ask a table line to hold `|`. Red: S28 "bcd" (the one with `|-`).
  - Line break in a block: end a paragraph block at each line break. Red: S28 "bcd" (the one
    without `|-`); S26 "breaking".
  - Cells: make a table row one block. Red: S28 "ped" and the found word "cell that starts with
    U+FEFF".
  - Indented table: drop the indent condition of the table shape. Red: S29 "abc".
  - Unlisted link form: copy only the form and reduce the rest of its block. Red: the found word
    "link address that holds brackets" (S32's "unbreakable" stays refused: the `<` rule copies
    its block).
  - Label: treat as a listed form a label with a backtick or `$` (red: S32 "bc"); let `\` be an
    ordinary label character (red: S32 "cde" on `![a\](zq)`); let a label hold `<` and leave that
    `<` out of the `<` rule (red: S32 "cde" on `[<ab:](q)>`).
  - Guards of a web link (D62): in `RenderedTextTest`, a found word for a five-digit port, a
    last label that starts with a digit, userinfo, `&` in a non-web address and a Hangul filler
    label; for punycode, an empty label and a non-ASCII host, where the refusal only costs on the
    page of the check, a case that the string stays as stored (`translation/R1-S16`). `_` has no
    line of its own: it is outside the host characters. Break each guard in turn. Red: its case.
  - Link form in a code span: skip code spans in the `](` search. Red: S32 "cde" on the code
    span.
  - Control character: let a link address hold one. Red: S32 "ab".
  - Table indent: do not ask table lines for the same indent. Red: S28 "bcd" (after the list
    item).
  - Table white space: do not ask about white space at the ends of a table line. Red: S28 "bcd"
    (the one with U+00A0).
  - Definition: drop the `]:` search and the rule for a `]` in a string that holds `]:`. Red:
    S33, all four words, and the found word "reference defined elsewhere".
  - Title: append every link title after its block's text. Red: S34; S16's words stay in order.
  - Optional field: render `script` and `text` without the null check. Red: S35 (500), also S8's hidden script
    and S9.
  - Pairing (code gate F1), each red on its found word in `RenderedTextTest` (S22): drop the rule
    of three ("ab"); one bottom for all run lengths ("ba"); keep the runs between a pair ("cc").
  - Table guards (F2), same test: no cell count ("efg"); allow `\|` ("bcd").
  - List guards (F2), same test: allow a number other than 1 after a paragraph, two marker
    indents, bullets with numbers, more than four spaces after a marker (all "bcd"); allow
    indented text above a list ("abc"); allow item text that is no plain text ("bc"). The
    delimiter guard has no case: with one indent the page starts a new list at the other
    delimiter, so reading one list makes no new word, and the indent guard refuses the rest
    (300,000 generated strings without the delimiter guard: no made-up word).
  - Quote and fence guards (F2), same test: drop the plain-line check of a quote part ("bc");
    allow a backtick in the opening line, a closing row shorter than the opening one, text after
    the closing row (all "bcd").
  - Inline guards (F3), same test: allow `(` in an address ("ba"); read a supplementary
    character next to `_` as punctuation ("a𝐀"); give an invalid code point no text instead of
    U+FFFD ("bd"). A line break in a link title: allow it; red: the new `translation/R1-S16`
    case (`IndexOutOfBoundsException` instead of the stored string).
- [x] 3.5 Run `scripts/full-build` once and `scripts/check-scenario-coverage.sh`. Verify: both
  exit 0. Result: `scripts/full-build` at c94d34a86, exit 0 in 11:50 (backend, vitest, checks,
  coverage, bridge ok); later commits hold tests and task lines only, and `ci-ok` on the head is
  their proof.

## Workflow follow-up

- Code review gate.
- Archive in the same PR; the `translation` Purpose does not change.
- Mark the PR ready for the final code owner review. "Decisions to check" names the changed
  `translation/R1-S8` under "Engineer must look". No `llmCheck`: prompt and key are unchanged.
