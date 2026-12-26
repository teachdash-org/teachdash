# Tasks

## 1. Failing tests

- [ ] 1.1 Add `translation/domain/RenderedText` with `static String of(CharSequence source)` as a
  `STUB` that returns the string unchanged; it is not wired into the service. Verify:
  `./gradlew compileTestJava` passes.
- [ ] 1.2 Add `translation/api/TranslationRenderedWordsTest` with one HTTP test per scenario
  `translation/R1-S14` to `R1-S23` and `R1-S25`, each `@DisplayName` starting with its ID;
  refused words are seeded in the cache and the provider call count is checked. Verify: S14-S18,
  S23 (at "unbreakable") and S25 (at the joined word) fail on an assertion in the THEN step; S19-S22 pass (negative and "stays accepted" cases, proven in 3.3).
- [ ] 1.3 Add `translation/domain/RenderedTextTest` for `translation/R1-S24` with the counting
  `CharSequence` and the hostile patterns: backtick runs of growing length, `$a `, `$$ `, `[`,
  `[](`, `[a](x "`, `![`, `<`, `*a `, `a* `, `_a `, `*a_ `, `&`, `&#`, `\`, `|`, `- ` lines,
  `> ` lines. No pattern opens a fence, which would make the last paragraph literal. Verify: it
  fails on the missing "unbreakable".
- [ ] 1.4 Change `TranslationSelectionTest.aContextThatIsNotInOneStringOfTheItemIsRefused` to the
  new `translation/R1-S8`: the "café" and "unbreakable" refusals and the "un break able" case
  leave it (covered by S15, S14 and S19), the new items and cases enter. Verify: it passes with
  the stub (proven able to fail in 3.3).

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Implementation (backend)

- [ ] 3.1 Write `RenderedText` as the design says (blocks, inline pass, pairing, one output) and
  remove the `STUB` mark. Verify: `RenderedTextTest` passes.
- [ ] 3.2 Add the second form to `TranslationService.requireInItem` for the Markdown fields by
  item type and top-level key, only after no stored string matched; update the comments that
  describe the match. Verify: `TranslationRenderedWordsTest` and `TranslationSelectionTest`
  pass, `HiddenPartTranslationTest` and `TeacherOnlyTranslationTest` pass unchanged.
- [ ] 3.3 Prove each negative case can fail: apply the break, see the named test fail for that
  case, restore, and record break and failure.
  - S8, another string: match the words of all strings joined into one list.
  - S8, hidden script and gap answer: build the second form from the stored payload of every
    item type instead of the student view (and render every string).
  - S8, addresses: render a link and an image as label plus address.
  - S8, "snakecase" and "23": remove every `*` and `_`.
  - S19: check Markdown fields only in the rendered form.
  - S20: render every translatable string, the title included.
  - S21, code, formulas, autolink, escapes, `&#42;`: remove every `*`, decoded ones included.
  - S21, `\&iuml;`: resolve escapes first and decode entities in a second pass.
  - S22, blank line, block marker and `|`: do not reset pairing at a block start.
  - S22, "underscore" and "lone": remove every `*` and `_`.
  - S22, reference link: render `[x][y]` as `x`.
  - S22, "koža" and "rosé": add `zcaron` to the names; accept an entity without `;`.
  - S23: put the words of the rendered form, followed by the stored ones, into one list.
  - S24, the cost bound: make the code span search forget that it found no closer.
- [ ] 3.4 Run `scripts/full-build` once and `scripts/check-scenario-coverage.sh`. Verify: both
  exit 0.

## Workflow follow-up

- Code review gate.
- Archive in the same PR; the `translation` Purpose does not change.
- Mark the PR ready for the final code owner review. "Decisions to check" names the changed
  `translation/R1-S8` under "Engineer must look". No `llmCheck`: prompt and key are unchanged.
