# Proposal

## Why

The backend stores a `caption` per picture (every mode) and `otherAnswers` per picture (`type` mode), and lets two pictures share a label in `type` (issue #1073; backend #1068). The web client knows none of it: the view hides captions, any change made inside the type editor drops both properties, and a repeated label is refused in every mode.

## Clarifications

Unattended run: every gate and question is delegated to the main agent, never the final review or a merge.

Given by the issue:

- G1: the caption is plain text.
- G2: every UI string goes through i18n, in `en` and `ru`.
- G3: ADDED R8 (editor, view, result) and R9 (Russian, phones, keyboard) of `web-item-label-pictures`; 2 requirements.
- G4: every screen works at 360 CSS px and by keyboard.

Given by the main agent at the start:

- M1: the editor keeps `caption` and `otherAnswers` on every edit.
- M2: a requirement of R1-R7 that becomes untrue may be MODIFIED (copied whole from current `main`, new scenario ids after the last `S<n>`); logged as a deviation from the issue under "Engineer must look"; check again that no open PR modifies the same requirement.
- M3: `student-content` is not changed (one layer per change). `openspec/specs/student-content/spec.md:100` names only `url` and `alt`: goes under "Not filed".

Answers (all decided by the main agent on the engineer's delegation):

- D1 (decided by the main agent on the engineer's delegation; engineer must look: placement): order in a picture row: Label, further answers, Caption, Alt text, upload.
- D2 (decided by the main agent on the engineer's delegation): the caption control is `TextArea rows={2}`.
- D3 (decided by the main agent on the engineer's delegation; engineer must look: copy): "Caption (optional)" / «Текст под картинкой (необязательно)», hint "Students see it under the picture." / «Ученики видят его под картинкой.»
- D4 (decided by the main agent on the engineer's delegation): with no further answer only the button "Add accepted answer" stands; the counter shows from the first entry.
- D5 (decided by the main agent on the engineer's delegation): the field is "Other accepted answer n"; the `aria-label` of Add and Remove carries the picture number.
- D6 (decided by the main agent on the engineer's delegation): a mode switch keeps the further answers, warns before, shows a note after and restores them on switching back; no dialog, no disabled modes.
- D7 (decided by the main agent on the engineer's delegation): the group hint in `type` is "Add 2 to 12 pictures."; `pick` and `drag` keep theirs. R1 is MODIFIED.
- D8 (decided by the main agent on the engineer's delegation): the remove dialog has a second body text only when the row has a caption or further answers.
- D9 (decided by the main agent on the engineer's delegation): a list-level server error stands under that Add row, plus the banner, as for extra labels.
- D10 (decided by the main agent on the engineer's delegation): the caption in the view is muted `--text-base` with `pre-wrap`; existing tokens only.
- D11 (decided by the main agent on the engineer's delegation): `figure`/`figcaption` plus `aria-describedby` from the control.
- D12 (decided by the main agent on the engineer's delegation; engineer must look: against the researcher's recommendation): no "Translate" on the caption in this change. The issue does not ask for it, translation has open work of another owner, and adding it later is easier than removing it. One line under "Not filed".
- D13 (decided by the main agent on the engineer's delegation; engineer must look): a wrong row shows one "Right answer:" list as gap fill does ("a or b"). R7 is MODIFIED.
- D14 (decided by the main agent on the engineer's delegation): no caption in the result rows.
- D15 (decided by the main agent on the engineer's delegation): a stored `otherAnswers: []` behaves as `extraLabels: []` does today.
- D16 (decided by the main agent on the engineer's delegation; engineer must look: visible): in the two-column view, controls under captions of different length are not aligned.
- D17 (decided by the main agent on the engineer's delegation; engineer must look: deviation from the issue): R1, R2, R3 and R7 are MODIFIED beside ADDED R8 and R9, each copied whole from current `main`, with new scenario ids after S15, S21, S10 and S10.
- D18 (decided by the main agent on the engineer's delegation): the assertion at `Editor.test.tsx:326` changes from the old hint to the `type` hint. A `reviewer` checks the test diff before the code gate. Corrected by D25: the test also gains assertions, so their number does not stay; never fewer.
- D19 (decided by the main agent on the engineer's delegation): the four slices of the researcher are the plan for `tasks.md`.
- D20 (decided by the main agent on the engineer's delegation): the second body text of the remove dialog shows when the row holds a non-blank caption or at least one non-blank further answer. Further answers kept but hidden in `pick` and `drag` count, because they are lost with the row too. Blank fields do not count.
- D21 (decided by the main agent on the engineer's delegation): the shot list gains "view without captions", "marked control keeps its caption" and "list-level too-many error under the Add row". A state that cannot be reached locally gets a `no shot: <reason>` line instead.
- D22 (decided by the main agent on the engineer's delegation): the critic's findings F1-F10 are accepted, each fixed as its report writes it. F11 is not filed and gets a "Not filed" line.
- D23 (decided by the main agent on the engineer's delegation; follows from D6 and from R2-S3 to R2-S5, one rule for each kind of text on its own): a warning shows while its rows stand on the screen, a note shows while its texts are kept hidden by the present mode, and both can show together. "type" with further answers, then "pick": the answers note. An extra label added there: the extra-labels warning as well. Back to "type": the answers are back with their warning, the answers note is gone and the extra-labels note shows. Each switch announces only the note that appears with it. A Save sends only the texts of the present mode. The footer reads "Saved" when the sent payload equals the stored one, so back in "type" with the kept extra label it reads "Saved".
- D24 (decided by the main agent on the engineer's delegation; engineer must look: copy): one term, "other accepted answers" / «другие допустимые ответы», in every text. `answers.willRemove`: "Other accepted answers exist only in typing mode: the other modes remove them." / «Другие допустимые ответы есть только в␣режиме ввода: в␣остальных режимах они удаляются.» `answers.counter` ru: «Другие допустимые ответы: {{count}} из␣{{max}}». `errors.answers.tooMany` ru: «Других допустимых ответов может быть не больше␣{{max}}.» (␣ = U+00A0.)
- D25 (decided by the main agent on the engineer's delegation; amends D18): the R1-S2 test changes its hint assertion and gains assertions for "Add accepted answer" and "Caption (optional)" (place in the row, content `lang` of the caption); never fewer assertions, a `reviewer` checks the diff.
- D26 (decided by the main agent on the engineer's delegation): R8-S13 speaks of the DOM text with its line break; R9-S3 proves in the e2e that the lines of a caption stand under each other.
- D27 (decided by the main agent on the engineer's delegation, in the code phase; engineer must look: two scenarios changed after the spec approval): the GIVEN of R9-S1 names three pictures instead of two, because "Remove picture" is disabled with two (R1-S11) and the scenario presses it. The GIVEN of R8-S7 says that the item is stored with `extraLabels: []`, because "Save" is disabled when the item, back in "type", equals the stored one. The WHEN and THEN of both are unchanged. Shot 4 is two crops, because the client check stops the send before the server's caption error can stand beside the answer errors.

Also confirmed as decided by the sources: plain text, never Markdown; content `lang` on the caption; the caption is not in the drag button's name; `correct` rows have no right-answer line.

Not filed:

- `openspec/specs/student-content/spec.md:100` names only `url` and `alt` (M3).
- No "Translate" on the caption (D12).
- A remount of `ui/EditorPane` at 64rem would lose answers kept hidden in `pick` and `drag`; `main` does the same with extra labels; read from a comment, not traced (D22).

## Research

One angle: a `frontend-researcher` on the editor, view and result together. Conclusions: the view hides captions, any change made inside the type editor drops `caption` and `otherAnswers` (opening an item and a title-only edit keep the stored payload), and a repeated label is refused in every mode. R1-S2, the body of R2, R3-S1 and the body of R7 become untrue; R4, R5 and R6 stay true and are extended by R8 and R9; no other web capability becomes untrue. No new token, dependency or shared control. One existing assertion changes (and its test gains assertions, D25).

## What Changes

- Editor: an optional caption per picture; in `type`, up to 4 other accepted answers per picture, kept on every edit; repeated labels allowed across pictures in `type`; a warning and a note around a mode switch; server errors at the new fields; a fuller remove dialog text when a row has more texts.
- View (the one view of the item, wherever it is shown): the caption as plain text under its picture, named in the control's description.
- Result (lesson page and teacher's results): a wrong row lists every accepted answer.
- All in `en` and `ru`, at 360 CSS px and by keyboard.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-label-pictures`: ADDED R8 (editor, view and result) and R9 (Russian, phones, keyboard); MODIFIED R1 (the draft's hint and row parts), R2 (repeated labels), R3 (the projection), R7 (the right answer).

## Impact

- `frontend/src/items/labelPictures/` (editor, messages, projection, view, result rows, limits, CSS), `frontend/src/items/resultUnits.ts` and `items/gapFill/entry.tsx` (the list formatter moves), `en.json`, `ru.json`, Vitest and Playwright tests.
- No backend, API, database or dependency change. The backend contract is `openspec/specs/item-label-pictures/spec.md`.

Out of scope: `student-content` and any backend change; "Translate" on the caption; captions in the result rows; aligning the controls of the two-column view.
