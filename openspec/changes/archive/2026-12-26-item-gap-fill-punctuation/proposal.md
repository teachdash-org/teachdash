# Proposal

## Why

In a dictation a gap often holds a whole sentence. Today a student who types "if it rains we stay in" for "If it rains, we stay in." is marked wrong, because only trailing `.!?…` is ignored. The teacher needs a per-item switch that ignores punctuation (issue #1069).

## Clarifications

Every answer below was decided by the main agent on the engineer's delegation, after one researcher gave options; where options were close, the one easiest to undo was taken. Given by the issue and not open: off by default; apostrophes and hyphens inside a word still count; no step empties a non-empty string; 100 characters per accepted answer; teacher scoping tested; scenarios in `en` and `ru`.

- D1. **Flag.** Optional boolean `ignorePunctuation` in the payload beside `segments` (not per gap, not an item column). A non-boolean is 400 `payload.ignorePunctuation` `INVALID_TYPE`; `null` counts as absent and is not stored or returned; an explicit `false` is stored and returned as sent; absent stays absent. Absent and `false` check as today. Inside a segment it stays an unknown property (R2-S8). Reason: precedent of the boolean payload options of true-false and test items; #1074 is one switch. (decided by the main agent on the engineer's delegation)
- D2. **Order.** One extra step on both sides, after the R5 language rules and their NFC and before the trailing `.!?…` step and the decimal step of answers R4. It is a separate entry point used only by the gap-fill check and marks. Reason: after the decimal step `0,5,` would not equal `0.5`; word box, label pictures and vocabulary practice share the normaliser and must not change. (decided by the main agent on the engineer's delegation)
- D3. **Characters.** An explicit list, not the Unicode punctuation class: `. , ; : ! ? … ¿ ¡ " ( ) [ ] { }`, every quote answers R4 maps to `"`, and `‚ ‹ › ‒ ―` are always ignored; `'` and `-`, including a quote or dash answers R4 maps to them, follow D4. Reason: the Unicode class would also drop `% / @ # & *`, and adding a character later is easier than explaining a lost one. (decided by the main agent on the engineer's delegation)
- D4. **ENGINEER MUST LOOK.** `'` and `-` count only between two letters, digits or combining marks (`don't`, `well-known`, `из-за`, `5-10`); elsewhere they are ignored like other punctuation. So `dogs'` equals `dogs`, `'s` equals `s`, `'yes'` equals `yes`, and `Москва — столица` equals `Москва столица`. Reason: the issue keeps only apostrophes and hyphens inside a word, and a rule applied to both sides cannot tell a possessive or contraction mark from a quote. (decided by the main agent on the engineer's delegation)
- D5. **Numbers keep their meaning.** `.` `,` `:` between two digits are kept, and a number keeps its leading `-`, `.` or `-.` when no letter, digit or `.` stands directly before that sign. So `-5` never equals `5`, `(-5)` equals `-5`, `.5` never equals `5`, `0,5` equals `0.5` and never `05`, `wait...5` equals `wait 5`, and answers R4-S10 to S13 still hold. The rule protects only a sign or separator written directly at its digits; otherwise the general rule applies on a flagged item, an accepted limit: `,5` equals `5`, `- 5` equals `5`, `10 - 5` equals `10 5`, `‒5` (figure dash) equals `5`, and `−$5` equals `$5` (`$` still counts). Reason: a punctuation switch should not change a number; a dash with a space after it cannot be told from a dash between words, the other cases are rare in a dictation, and widening the rule later is easy. (decided by the main agent on the engineer's delegation)
- D6. **Symbols** `% / \ @ + № # & * = $` and every character not listed still count. Reason: they carry meaning (`50%` is not `50`). (decided by the main agent on the engineer's delegation)
- D7. **Spacing.** Each ignored character becomes a space; then runs of spaces collapse and the ends are stripped. So `yes,no` equals `yes no` and `yes, no`, never `yesno`; `e.g.` equals `e g`, never `eg`. Reason: the stricter reading, so loosening it later is easy. (decided by the main agent on the engineer's delegation)
- D8. **Never empty.** When the step would leave nothing, the text stays as it was before the step, so `!` differs from `?` and from an empty answer. Reason: the issue, and as answers R4-S9. (decided by the main agent on the engineer's delegation)
- D9. **Student view** does not show the flag. Reason: the view of item-gap-fill R1 is an allowlist, #1074 says the student view does not change, and adding it later is additive. (decided by the main agent on the engineer's delegation)
- D10. **Spec delta.** ADDED item-gap-fill R3 only, nothing MODIFIED; R3 says itself that a flagged item's step is an exception to the order of answers R4, that only "inner punctuation is not ignored" of answers R4-S8 does not hold (its trailing-punctuation removal still runs), and that the payload of R1 may have the flag. Reason: R3 names the exception, so the main specs do not contradict each other; a MODIFIED R4 would copy 20 scenarios for one clause; no clash with the open PRs #1297 and #1295. (decided by the main agent on the engineer's delegation)
- D11. **No migration**: `payload` and `item_snapshot` are jsonb. (decided by the main agent on the engineer's delegation)
- D12. **Editing the flag** is an ordinary item edit: a stored result stays until the next submit (as answers R4-S20) and the snapshot keeps the flag the answer was checked with. Lesson, course and share copies copy the payload as is; import extractors leave the flag absent. Reason: the existing rules for any payload change. (decided by the main agent on the engineer's delegation)
- D13. **Limits** do not change (100 per accepted answer, 200 per given answer), and repeated accepted answers are still found by exact match only. Reason: the issue keeps the limit, and the flag may be switched at any time. (decided by the main agent on the engineer's delegation)
- D14. **Existing tests are not edited**: `GapFillPayload` keeps a one-argument constructor beside the new component. That Jackson still binds the canonical constructor is verified in pass 2. Reason: no approved test changes. (decided by the main agent on the engineer's delegation)
- D15. **Known gap, not fixed here** (routine): the current editor (`frontend/src/items/gapFill/Editor.tsx:92`) sends `{segments}` only, so an edit in the UI drops a flag set through the API until #1074. No new issue: #1074 covers it. (decided by the main agent on the engineer's delegation)
- D16. **Mapped dashes.** The step runs after the answers R4 quote and dash mapping, so a mapped dash follows D4 (`word—word` equals `word-word`) and `‒ ―` are always ignored. Reason: D2 places the step after the R5 rules, where the mapping is already done. (decided by the main agent on the engineer's delegation)
- D17. **Digits.** "Digit" in D5 is `0` to `9`, as in the decimal step of answers R4; a digit in the `'`/`-` rule of D4 is any Unicode digit, as `Character.isDigit`. (decided by the main agent on the engineer's delegation)
- D18. **No unit test for the digit split.** No scenario pins the digit split of D17 or a sign straight after another sign (`5-.5`); both were checked by reading in the slice review. Reason: both are rare in a dictation, and a test can be added later without touching the code. (decided in the code phase on the engineer's delegation)
- D19. **ENGINEER MUST LOOK. The approved test of R3-S6 gets three more cases after the code.** The code-gate review found that the rule keeping `.` and `,` between two digits (D5, R3-S6) could be removed with every test green. The test now also submits `0 5` for `0.5` and `1 000` for `1,000` ("en") and `0 5` for `0,5` ("ru"), each `wrong`. No assertion is removed and no THEN changes; the scenario text is not edited, because its GIVEN already says that these separators are kept. The tests gate is requested again. Reason: a student's `0 5` must not pass for `0.5`; a separate test file written after the code would have no true pass-1 red run for the gate. The fail proof is a break of the production code. (decided by the main agent on the engineer's delegation)

## Research

One angle (researcher-1): where the flag lives, where the step goes, which characters it ignores, and what else reads a gap-fill payload. Conclusion: an optional payload-level boolean, one step in the gap-fill check only, one ADDED requirement, no migration, no clash with #1297 or #1295.

## What Changes

- The `gap-fill` payload gets an optional boolean `ignorePunctuation` (item-gap-fill R3).
- On an item with the flag `true`, punctuation and the spacing around it do not count, on both the accepted and the given answer, in the result and in the per-gap marks.
- A payload without the flag, or with `false`, behaves as today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-gap-fill`: new R3. No existing requirement is modified.

## Impact

Backend only: the gap-fill payload, its check and marks, and the answer normaliser (a new entry point). No migration, no new dependency, no new endpoint. The request and response of the `gap-fill` type gain one optional boolean.

## Out of scope

- The editor switch (#1074); the student view does not change.
- Word box, label pictures, vocabulary practice and other item types.
- A per-gap flag, and ignoring symbols such as `%` or `@`.
- Re-checking stored answers.
- Import: the gap-fill extractor does not set the flag.
