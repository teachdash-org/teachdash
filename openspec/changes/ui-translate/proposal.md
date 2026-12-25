# Translate selected words in a lesson and add them to the dictionary (issue #497)

## Clarifications

Unattended run: no question was asked of the engineer. O = the engineer (owner), M = the main agent, D = decided in the unattended run on the engineer's delegation, S = found by the spec writer in the code, for the main agent to confirm.

- O1. Not waiting for #505. Views: student lesson page, student homework page, teacher lesson preview. The live page is out of scope: it gets the control from the shared item frame when #505 is built, and #505 adds the check.
- O2. No outside LLM, no key. Tests answer the endpoints with stubs; a real translation cannot be tried on the local stack, and the "Live check" block says so. #1126 / PR #1147 is not ours.
- O3. A translation is requested only on pressing "Translate", never on selection.
- M1. Frontend only, no tests gate, at most 4 ADDED requirements `web-translate` R1-R4; `web-translate` is added to `FRONTEND_CAPABILITIES`.
- M2. Neither the selection, the context nor the translation goes to logs, analytics, the URL or browser storage.
- M3. Vitest for what jsdom can check; e2e only for real selection, the 360 px sheet, focus and keyboard, on all 3 projects, independent of macOS focus and fonts.
- M4. No new dependency, no new or changed token, radius or shadow. A needed `design-code.md` text goes to the PR block "Decisions to check".
- D1. Marking is opt-in: an element that renders exactly one stored string is marked. Unmarked text offers nothing. Inside a `Content` root the context is the nearest block (paragraph, heading, list item, table cell); elsewhere the marked element. Gap-fill, dropdown and word-box sentences get a span per text segment.
- D2. Not offered: text inside `button`, `input`, `select`, `textarea` (so reorder, sort, matching and word-box chips and dropdown options become translatable only where a result view shows them as plain single strings); the item-level hint; a hidden audio script; typed answers; an accepted answer that is not one stored string (shown inside a view or joined), while the right answers in result rows are offered; joined values; the teacher's comment; verdicts; the attempts line; UI labels; the translation column of a word list; image alt texts; lesson and part titles. Item titles are offered, except inside a link. A closed homework item offers nothing.
- D3. Test options and the numeric question sit in a `<label>` and ARE offered. Guard: a mouse click that ends with a non-empty selection inside that label does not activate the control. Touch and keyboard clicks are never suppressed. Decided in the unattended run: a click on the control itself is never suppressed, so a leftover selection cannot block a radio.
- D4. A selection is judged by the text nodes it really covers, so a triple click is one block. Words the selection cuts are completed by the word rule. A selection without a word shows no button.
- D5. Text is collected by walking text nodes, never `Selection.toString()` or `textContent`: formula nodes, the hidden "opens in a new tab" text and controls become a space, and `<br>` counts as a space. A selection of only a formula shows no button.
- D6. Limits: 10 words and 100 UTF-16 units (**deviation**: the issue names only the words; the backend refuses more units). Over either the button is `aria-disabled` (**deviation** from "disabled": it stays focusable so its hint is reachable). Context: a window of whole words around the selection, at most 120 words and 600 units.
- D7. Secondary text button "Translate" below the selection's end; from 64rem it flips above when there is no room below; below 64rem never above, and it is kept above the tab bar: it may cover lesson text below the selection's line, not the selection's end where there is room, and never the tab bar. It takes no layout space and no focus. In DOM order it comes right after the marked element (after the label for D3). Decided in the unattended run: the button is portalled into one host element inserted after its target; a marked element only carries the mark, and a selection re-renders no item.
- D8. Everything is captured when the button appears; the press uses the captured data. The button stays while pressed, while its panel is open and, after closing, while it has focus.
- D9. One non-modal `role="dialog"` panel: a popover from 64rem, a bottom sheet above the tab bar below it, at most half the window high, own scroll. No page lock, no `inert`. `ui/Dialog.tsx` and `ui/AnswerFrame.tsx` are not touched (#1142, #1141). Decided in the unattended run: the popover sits beyond the button and does not cover it.
- D10. Focus moves into the panel on open; Escape, the close button and Tab out return to "Translate", or to the item's frame when it is gone, never to `<body>`. A completed outside press closes it and leaves the focus there. One panel at a time; a late answer of a closed or replaced panel is dropped. Escape with only the button shown hides it. Decided in the unattended run: a new offerable selection while focus is in the panel closes it and focus goes back to "Translate".
- D11. The panel quotes the selected words (expanded) with the course language as `lang`; the translation has the reader's native language as `lang`. No custom highlight.
- D12. Language pair by the existing `languagePair`, "English – Russian". **Deviation** from the issue's "English to Russian": no Russian cases, and it equals the dictionary pages.
- D13. Errors: both 429 codes one text saying the limit resets at midnight UTC, no retry; the 503/504/502 codes and any unexpected failure one text with "Try again"; a network error its own text with "Try again"; 409 `TRANSLATION_NOT_APPLICABLE` its own component text; 400 field errors one text (select other words, reload if the lesson changed); 404 (**not in the issue**) "no longer available". No raw code.
- D14. Hidden: no `targetLanguage`, native language equal to it, no native language (admin), or the course list failed to load (no error shown).
- D15. Add to dictionary: students only, on success only, with course, lesson, item, the selection trimmed in NFC, the translation and the context. 409 `DUPLICATE_ENTRY` is shown as added; 409 `VOCABULARY_LIMIT_REACHED` its text, no retry; other failures with retry. Closing the panel does not cancel a sent add. Decided in the unattended run: "In your dictionary" has its own status region.
- D16. The spec promises that the button is reachable by Tab once a selection exists, not a keyboard way to select text on a read-only page.
- D17. Known gap: words split by markup or HTML entities (`**Anna**'s`) get the 400 text; matching on rendered text would be a backend issue. Decided in the unattended run: filed as #1153.
- D18 (critic Q1, F1). Accepted for v1: a double click on a word in a test option acts as one click on the option: its first click replaces a radio pick and toggles a checkbox; the second click is suppressed. The pick is visible and nothing is sent until the student presses the answer button. Radios and checkboxes alike; goes to "Decisions to check". Undo: stop offering options.
- D19 (F3). Only a completed press outside (down and up without a scroll or `pointercancel`) closes the panel. "Translate" itself does not count as outside.
- D20 (F4). The button stays while its panel is open and, after closing, while it has focus.
- D21 (F6). On the press of "Add to dictionary" focus moves to the dialog.
- D22 (F8). A selection that is partly in unmarked text offers nothing (whitespace and D5's skipped nodes do not count).
- S1 (**adapts D7**). A test or true-or-false `fieldset` is natively disabled on a locked item and a sent homework, and it would disable a button placed inside it. When the marked text is in a disabled `fieldset`, the button follows the `fieldset` instead of the label or legend.
- S2 (**corrects the researcher's table, follows D1**). Students' pages draw result rows only for matching, sort, reorder, picture labels, free text, voice and photo answer; the other types mark answers in the view. In picture labels "type" mode the sent label is typed and the right label is not in the student view, so neither is offered.

## Research angles

1. `frontend-researcher`: the item views, the control, states, copy and the visual plan. Conclusion: one provider per page consumed in the shared item frame, opt-in marks, a non-modal popover or sheet; no new dependency or token.
2. Backend contract of the translate and vocabulary endpoints and the word rule. Conclusion: the context must lie in one stored string; `NOT_IN_ITEM` is a field code under `VALIDATION_FAILED`; the word rule ports to the browser with identical output.

## Why

A reader of a lesson in the course's target language has no way to look up a phrase without leaving the page, although the translate endpoints (#436) and the dictionary (#433) exist. This finishes the reading side of milestone 06.

## What Changes

- On the student lesson page, the student homework page and the teacher's preview, a selection in item text offers a "Translate" button.
- A press opens a popover (desktop) or bottom sheet (phone) with the translation, or a readable error.
- Students can add the translated words to their dictionary from it.
- Item views mark the elements that hold one stored string; gap-style sentences get a span per text segment.
- `web-translate` joins `FRONTEND_CAPABILITIES`.

Out of scope: the live lesson page (#505), any backend change, translating a whole paragraph or page, translations shown inline, the dictionary page (#498).

## Capabilities

### New Capabilities
- `web-translate`: translating selected words of a lesson item and adding them to the dictionary (R1 control and request, R2 result and errors, R3 add to the dictionary, R4 phone layout, focus, accessibility and Russian).

### Modified Capabilities

None. Checked: `web-student-content` (R4-S1: the button is secondary and only there with a selection, and no live region is added to an item), `web-homework` (R16-S4 is about the bar with no sheet open), `web-content-items` (R22: requests on open and the "not saved or sent" notice stay true), `web-client` (R5: the client's translated messages are unchanged), `web-item-wordlist` (the preview still has no add actions).

## Impact

- `frontend/` only: item views, `ui/LessonItem*`, `ui/Content`, the three pages, the API modules, `en.json`, `ru.json`, e2e specs.
- Uses `POST .../translate` (student and teacher) and `POST /api/student/vocabulary` as they are.
- No new dependency, token or migration. `scripts/check-scenario-coverage.sh` gains one capability name.
- Open PRs #1141 and #1142 also edit `en.json` and `ru.json`; only merge conflicts there are expected.
