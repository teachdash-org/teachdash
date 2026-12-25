# The student's dictionary page (issue #498)

## Clarifications

Unattended run: the questions were not asked. Every decision below was decided by the
orchestrator on the engineer's delegation (unattended), except E1-E4, which come from the
engineer or the issue.

Engineer and issue:

- E1. Use an existing icon for Dictionary, or draw one in the style of `frontend/src/ui/`. No icon library, no new dependency.
- E2. `web-client` R36 is copied from `main` (after #1043). Minimal edits in `en.json`, `ru.json` and what Andrei's open #1047 changes.
- E3. The row, the dialogs and the API module are reusable for #577, #499 and #592; nothing is built for them now.
- E4. Dictionary is current on `/student/vocabulary` only (the issue's wording).

From the specs on `main`:

- D1 (engineer must look). Four student links make these texts false, so they get the smallest true correction although the issue says not to change R36-S1 and S2: R36-S1, S2, S26, S29, S12 and R47-S4. R47 is a second MODIFIED requirement; MODIFIED ones do not count to the size limit.
- D2. `web-vocabulary` has R1-R3 only; the limit is 4.
- D3. A new scenario ID in a modified requirement continues after the last one on `main`.
- D4 (engineer must look). Texts that become false with Teachers under "More" get the smallest true correction as MODIFIED requirements, so no scenario on `main` asks for what a phone cannot do: `web-homework` R12 (requirement, S4, S5) and R11-S12, `web-student-content` R1-S10, R2-S15, R3-S15, `web-student-teachers` R1-S1. `web-client` R36-S11 and S24 are completed.
- D5. The icon is the existing `book` (no `web-client` R21 change). `design-code.md` lists the student links without Dictionary: the exact text is proposed for the engineer, the file is not edited.
- D6. A suitable course has a target language that differs from the student's native language (the backend answers 409 `TRANSLATION_NOT_APPLICABLE` for both cases). Narrower than the issue's "with a target language".
- D7. Dictionary's current rule matches `/student/vocabulary` exactly; #577 extends it.

Design:

- U-search (engineer must look; deviates from the issue's wording). The students and courses lists have no search. The pattern is the admin teacher list (`web-admin-teachers` R6): 300 ms debounce, Enter at once, trimmed, `?q=&page=`, page dropped on a new search.
- U1. A full-width list page with the count, search and pagers; not the short student link list.
- U2. A row is a `DataTable` `primary-fit` row with a visually hidden header: word, badge, translation, sentence, language pair, actions.
- U3. Long texts wrap and are never clamped.
- U4. Row actions are quiet icon and word, "Edit" and "Delete", named with the word, not red.
- U5. A teacher's entry has the neutral badge "From your teacher" with the `people` icon.
- U6. The language pair is a muted small line with an en dash.
- U7 (engineer must look). A heading per run of one lesson, also when it is the only group, with the course title as a muted line under a lesson heading; the issue asks only for the lesson title, but two lessons may share one. A group cut by a page border repeats its heading.
- U8 (engineer must look). `lang` on the word, the sentence and the translation; none on lesson and course titles, because the API gives no language for them. Departs from a broad reading of the issue.
- U9. With no suitable course "Add word" is natively disabled with a visible hint; while courses load it is disabled without a hint.
- U10. If the courses fail to load, the button is disabled and the page shows an error with "Try again"; success focuses the button (the search field when it stays disabled, F2).
- U11. Add dialog order: Course (preselected when there is one), Word, Translation, Sentence "(optional)".
- U12. The one-line inputs have `autocomplete="off"` (F6) and the three text fields have `lang`; no `maxLength` and no checks in the browser.
- U13. Field errors stand under their fields; the three 409s, network errors and 5xx are a message above the footer.
- U14. No unsaved-changes guard in the form dialogs, as the other form dialogs on `main`.
- U15. After an add, `q` and page are kept and the success message names the word and "Other words", where it was sorted.
- U16. After an edit only the text, translation and sentence of the row are overwritten (F8); after a delete focus goes to the next row, else the previous, else "Add word", else the search field. PATCH sends only changed fields.
- U17. A gone entry (404 on edit or delete) closes the dialog with a banner and reloads; a 404 on add keeps the dialog and texts, re-reads the courses and clears the choice.
- U18. The edit dialog shows course, lesson and languages read-only and sends `{}` when nothing changed.
- O1. Courses whose target language is the native language are left out (as D6).
- O2. Page size 20.
- O3. The lesson's course is shown under its heading (as U7).
- O4. The empty text names teacher-added words although #499, which gives teachers a UI, is not built yet.
- Rejected: skeleton rows (the design asks for "Loading…"), a new list component, a drawn icon, `maxLength` on inputs.

Spec critic, round 1 (decided by the orchestrator on the engineer's delegation, unattended):

- F1. A deleted or gone row is dropped at once. While the re-read runs the other rows stay; with none "Loading…" shows, never the empty or no-match text. A failed re-read keeps the remaining rows and shows the load error with "Try again", as `web-admin-teachers` does for a failed refresh; the success or gone message stays. The gone texts are "This word no longer exists." and "This course is no longer available.", with no claim about an updated list.
- F2. When "Add word" is disabled at the moment it should get focus, the search field gets it. Focus moves only if the student did not move it meanwhile.
- F3. After `TRANSLATION_NOT_APPLICABLE` a chosen course that is still offered stays chosen; one that is not is cleared; with none left "Add" is removed. A failed courses re-read keeps the course list, the texts and the alert, with no second alert.
- F4. After a refusal focus is on the submit button, on the course select when the choice was cleared, or on "Cancel" when "Add" was removed.
- F5. Each check is in the slice that builds its controls.
- F6. `autocomplete="off"` only on the two text inputs; `TextArea` is not changed.
- F7. One success or gone message at a time; it goes away on the next search, page change, Back or Forward, or when a dialog opens.
- F8. After `PATCH` only the text, translation and sentence of the row are overwritten; grouping never changes in place.
- F9. When both reads fail there are two alerts, the list's first; each "Try again" repeats its own read and follows its own focus rule.
- F10. The Tab order is checked with 21 entries.
- F11. Shots are added for the success message and the failed courses; the gone banner has none (same component and place as the load error).

Implementation (decided by the main agent on the engineer's delegation):

- U19. No `vocabulary.pair` key: `ui/languagePair.ts` composes the language pair, because the copy test requires Cyrillic in every `ru` string.
- U20. A list load still pending when an edit is saved is sent again, so an older answer cannot bring the old texts back.
- U21. After the spec gate the THEN of `web-vocabulary` R2-S11 and R3-S5 was made precise: a 500 shows the existing server error text, a network error the generic one. No behaviour changed.

## Research angles

Unattended run; two angles.

1. `frontend-researcher`: the page, the row, the dialogs, states, copy and the visual plan. Conclusion: a full-width list on the admin teacher list's search and pager pattern, one `DataTable` per lesson group, two form dialogs and the delete dialog; no new dependency or token (U1-U18, O1-O4).
2. `researcher`: navigation, spec text impact, tests to adjust and API facts. Conclusion: D4-D7; the existing tests to change are listed in `design.md`.

## Why

The backend keeps a dictionary for each student (#433), but the student cannot see it. This
change adds the page where a student reads, searches, adds, edits and deletes words.

## What Changes

- A student route `/student/vocabulary`: the dictionary grouped by lesson, with search and paging.
- Adding a word by hand for a course that allows translation; editing and deleting words.
- A fourth student navigation link, "Dictionary", after Teachers. Below 64rem the student's bar becomes Home, Homework, More, Profile, with Teachers and Dictionary under "More".

## Capabilities

### New Capabilities

- `web-vocabulary`: the student's dictionary page (R1 list, R2 add, R3 edit and delete).

### Modified Capabilities

- `web-client`: R36 (the fourth student link; new scenario R36-S34) and R47 (R47-S4).
- `web-homework`: R11 (R11-S12) and R12 (the student's phone bar).
- `web-student-content`: R1, R2, R3 (where the Teachers link is on a phone).
- `web-student-teachers`: R1 (R1-S1, the same).

## Impact

- `frontend/` only: a page, two dialogs, an API module, the rail, `DataTable` (`hideHead`), `en` and `ru` strings, tests.
- `scripts/check-scenario-coverage.sh`: `web-vocabulary` in `FRONTEND_CAPABILITIES`.
- No backend change, no migration, no new dependency.

## Out of scope

- The trainer and learned marker (#577), the teacher's view (#499), import (#592).
- Export and sorting options.
- Edits of `.agents/design/`.
