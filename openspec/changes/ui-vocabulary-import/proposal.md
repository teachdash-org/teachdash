# Paste a list of words into the dictionary (issue #592)

## Clarifications

Unattended run: the questions were not asked. Items 1-23 were each decided by the main agent on the engineer's delegation.

1. An opt-in full-screen variant of `Dialog` below 64rem, used only by the import dialog. No token change. `design-code.md` is not edited; the text it needs goes to the PR block. Decided by the main agent on the engineer's delegation.
2. After a partial result the textarea holds only the rejected lines, and under it stands "Line N: <reason>" with the quoted line. Decided by the main agent on the engineer's delegation.
3. N is counted in the text just sent. The list and the banner stay until the next submit. Decided by the main agent on the engineer's delegation.
4. The counts are one sentence with plurals; the "already" and "not imported" parts are left out at zero, the "added" part never. The page message after several runs sums the dialog's added and skipped. Decided by the main agent on the engineer's delegation.
5. A 404 (and a 409 `TRANSLATION_NOT_APPLICABLE`) uses the add dialog's recovery: the courses are read again, and for a 404 the choice is cleared with "This course is no longer available.". This departs from the issue's "standard error text". Decided by the main agent on the engineer's delegation.
6. The primary reads "Try again" after a network or 5xx failure, until the next submit. Decided by the main agent on the engineer's delegation.
7. The page button is quiet with the icon `plus`. "Import" in the dialog is disabled for a blank or over-limit text; crossing the limit is announced once. Decided by the main agent on the engineer's delegation.
8. The example line comes from a map of one sample word per content language, with `lang` on each part, and there is none for an unknown language. The pair reads "English – Russian" (`languagePair`), not "English to Russian". "Cancel" stays "Cancel" after a partial result. Decided by the main agent on the engineer's delegation.
9. The hint says that the dash needs a space on each side, which the issue does not say. Decided by the main agent on the engineer's delegation.
10. Every 200 reloads the list. A partial result keeps the same view and the dialog open, and closing it later shows no page message. With nothing rejected the list goes to page 1 and keeps `q`. Decided by the main agent on the engineer's delegation.
11. The limit texts give no number for the dictionary cap. Decided by the main agent on the engineer's delegation.
12. Both pages are one screen. The button stands between "Practise" (student only) and "Add word". Decided by the main agent on the engineer's delegation.
13. "Import" is disabled exactly when "Add word" is, described by the same single hint; the hint keeps its words. Decided by the main agent on the engineer's delegation.
14. After a courses retry the focus stays on "Add word"; the focus after a removal is unchanged. Decided by the main agent on the engineer's delegation.
15. After an import with nothing rejected the page changes to 1 with `replace`, with no "Page 1 of N" announcement and as the page's own change, so the success message is not cleared. Decided by the main agent on the engineer's delegation.
16. The teacher's full-dictionary text of the add dialog does not apply to the import, which has its own limit text for the student and for the teacher. Decided by the main agent on the engineer's delegation.
17. On the teacher's page a re-read after a 404 that finds the student gone shows the not-found page; one that finds the student deactivated shows the deactivated hint in the dialog and removes the primary. Decided by the main agent on the engineer's delegation.
18. The result wording: "5 words added to Anna Smith's dictionary, 2 already there." / «Словарь ученика: Анна Иванова. Добавлено 5 слов, 2 уже в словаре.» for the teacher; "5 words added, 2 already in your dictionary. You can find the new words under “Other words”." / «Добавлено 5 слов, 2 уже в словаре. Ищите в разделе «Другие слова».» for the student. The "Other words" sentence stands only when a word was added. Decided by the main agent on the engineer's delegation.
19. The teacher's limit text: "Nothing was added: these words would take the student's dictionary over its limit. Import fewer lines or delete words." / «Ничего не добавлено: с этими словами словарь ученика превысил бы лимит. Импортируйте меньше строк или удалите слова.». Decided by the main agent on the engineer's delegation.
20. `web-vocabulary` R3 and R5 are MODIFIED only in the Tab order line of R3-S1 and R5-S1. Decided by the main agent on the engineer's delegation.
21. The existing tests of those orders, and the header text in the test of R4-S2, change and still check as much. Decided by the main agent on the engineer's delegation.
22. The new requirements are R10 and R11. Decided by the main agent on the engineer's delegation.
23. The comment on `holdLead` in `VocabularyScreen.tsx` says that the page does not move only at widths where the language line fits on one line; at 360 it wraps and the list moves by one line, which is accepted (a finding of the review of #499). Decided by the main agent on the engineer's delegation.

## Research

- `frontend-researcher-1`: the contract, the counting, the dialog and the screen. Conclusion: one frontend change with no new token, dependency or icon and no backend work; one shared dialog; a repeated request stores no duplicates; the dash needs a space on each side, a 409 limit does not mean the dictionary is full, and imported words sit under "Other words".

## Why

The backend imports a pasted list of words (#591), but the web client adds words one at a time.

## What Changes

- An "Import" button on the student's dictionary page and on the teacher's page of a student's dictionary.
- One paste dialog for both: a course, a text area with a counter and limits, the counts of the result, the rejected lines with reasons, and the errors.
- A full-screen variant of the dialog below 64rem, used only here.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-vocabulary`: ADDED R10, R11; MODIFIED R3, R5 (the Tab order of one scenario each).

## Out of scope

- File upload, a preview table before the import, undo.
- Any backend change, a new token, dependency or icon.
- Editing `.agents/design/design-code.md`.

## Impact

`frontend/` only: `pages/`, `api/vocabulary.ts`, `ui/Dialog`, `ui/TextArea`, `ui/FieldErrors`, `en.json`, `ru.json`, Vitest and Playwright tests. No migration, endpoint or configuration.
