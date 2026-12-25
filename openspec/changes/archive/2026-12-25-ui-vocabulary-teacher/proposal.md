# The teacher's page of a student's dictionary (issue #499)

## Clarifications

Unattended run: the questions were not asked. Items 1-21 were each decided by the main agent on the engineer's delegation.

1. Row action: a link "Dictionary" (icon `book`, name "Dictionary: <name>"), first in the row; `ButtonLink` gets `rowAction`. Decided by the main agent on the engineer's delegation. Reason: navigation is a link, the destructive action stays last, and making the name a link would depart from the issue.
2. h1 "Dictionary for <name>" / «Словарь ученика: <name>», wide back link "Back: Students" / «Назад: Ученики», phone title bar with parent "Students". Decided by the main agent on the engineer's delegation. Reason: the pattern of the teacher's homework page; a colon form keeps the name in the base case.
3. Both badges are neutral `StatusBadge` with the `people` icon, "Added by you" / "Added by the student", then the learned marker. Decided by the main agent on the engineer's delegation. Reason: the issue asks for both; icon and word per the badge rule.
4. One muted language line under the header, and the dialog label "Translation (Russian)". Decided by the main agent on the engineer's delegation. Reason: the issue asks for the short line and for the dialog to name the language.
5. For a deactivated student "Add word" is disabled with a described hint; edit and delete stay. Decided by the main agent on the engineer's delegation. Reason: the backend answers 404 to an add for them and allows the rest; without it the teacher would loop.
6. Own copy for empty, duplicate and full, which says what the teacher cannot see. Decided by the main agent on the engineer's delegation. Reason: the duplicate check and the limit count entries the teacher does not see, so the student's texts would mislead.
7. Any 404 for the student (student read, courses, list, or a write followed by one of these) shows the standard not-found page, focus on its h1. Decided by the main agent on the engineer's delegation. Reason: the issue asks for it, and a retry could never succeed.
8. `web-teacher-students` R2-S1 and R3-S2 are affected and must not check less (engineer must look). Decided by the main agent on the engineer's delegation. Reason: the new link is a stop in the rows. How they are recorded is changed by item 18.
9. The success message after an add names the student. Decided by the main agent on the engineer's delegation. Reason: the teacher works with several students.
10. Scope: 2 ADDED `web-vocabulary` requirements plus MODIFIED `web-teacher-students`; #592 adds "Import" later, the header is ready for it and nothing is built. Decided by the main agent on the engineer's delegation. Reason: the reserved range R4-R5. Changed by item 18.
11. `design-code.md` is not edited; the needed text goes to the PR block "Decisions to check". Decided by the main agent on the engineer's delegation. Reason: it is not a file of this task.
12. The teacher's courses loader reads the student and the courses. When a re-read from the open add dialog shows the student is deactivated, no course is offered, "Add" goes away and the alert is the deactivated hint. Decided by the main agent on the engineer's delegation. Reason: "This course is no longer available" would be false and the retry would loop.
13. A failed student read counts as a failed courses read: one alert "The student's courses could not be loaded." with one retry, "Add word" disabled. Decided by the main agent on the engineer's delegation. Reason: both reads only gate "Add word" and the language line, so no new state is needed.
14. `web-homework` R18 is MODIFIED too (its keyboard scenario names the row's stops); the link-count tests of R18 get a narrower locator and no assertion is dropped (engineer must look). Decided by the main agent on the engineer's delegation. Reason: the new link would make it false.
15. The duplicate copy of item 6 also applies to the edit dialog. Decided by the main agent on the engineer's delegation. Reason: the edit dialog shows the same refusal.
16. MODIFIED also: `web-teacher-students` R1 (its text names the link) and R5 (its phone scenario says "both row actions"). Decided by the main agent on the engineer's delegation. Reason: both would be incomplete or false.
17. One shared screen with parameters for the student and the teacher; the student page tests stay unchanged; a `getStudent` read with `active` is added to `api/teacherStudents.ts`. Decided by the main agent on the engineer's delegation. Reason: a second copy of the page would duplicate about 300 lines.
18. The open PR #1093 (`ui-mail-links-students`) modifies `web-teacher-students` R2 and R3 and adds R6, and two changes must not modify one requirement in parallel. So R2 and R3 are not modified: the link gets its own ADDED requirement R7, which holds its place, the Tab order and that it stays enabled while the row's buttons are disabled; R2-S1 and R3-S2 keep their words and are read with R7. ADDED total: 3. This replaces the matching parts of items 8, 10 and 16 (engineer must look; R2-S1 and R3-S2 should name the link in the next change that modifies them). Decided by the main agent on the engineer's delegation. Reason: waiting would block #499 and #592 on a PR at its spec gate, and modifying anyway would let one archive overwrite the other.
19. Three points after the spec critique. `teacherVocabulary.emptyUnnamed` is confirmed: an empty list whose student name is unknown must still read as a sentence. Changed MODIFIED scenarios keep their IDs, because `openspec validate --strict` rejects a dropped ID. Correction of item 18 on R3-S2: its test needs no change (it starts from "Password reset link", and the link stands before it). R7 is read with every scenario of the capability that counts a row's Tab stops or disables "row actions", not only R2-S1 and R3-S2. Decided by the main agent on the engineer's delegation.
20. Wording after the build; no behaviour changes. (1) The `ru` `teacherVocabulary.empty` names the student, because `web-client` R15-S1 requires the same variables in both languages; `emptyUnnamed` keeps the old text. (2) Without a passed name the title and the language line wait for the student read and the courses read, which are one loader (R4-S5, R4-S7). (3) The name is also unknown when only the courses read failed and no name was passed (R4-S12). (4) R5-S16 says what shows with rows and with none, because "no row Loading…" could be read two ways. (5) The add dialog keeps an empty "Course" select when a re-read offers no course, as after a deactivation: recorded in `design.md`, since R5-S13 stays true without it. Decided by the main agent on the engineer's delegation.
21. Three points after the first review round. (1) The duplicate text no longer says that the word is not listed, because a visible word is refused the same way: "If you don't see it in the list, it may belong to a course you don't teach." (R5-S9, add and edit). (2) While the student read or the courses read is pending, the teacher's page holds one blank line, hidden from assistive technology, where the language line comes, so the list does not move at widths where that line fits on one line (where it wraps, as at 360, the list still moves by one line, which is accepted); R4-S7 and R4-S11 stay true, and the student page is unchanged. (3) The shot list gets the deactivated page (`dictionary-deactivated.png`). Decided by the main agent on the engineer's delegation.

## Research

- `frontend-researcher-1`: the contract, the row action, the split and the screen. Conclusion: no backend work, token or dependency; reuse the #498 screen behind a small variant; a deactivated student and the words the teacher cannot see need their own handling.
- `frontend-researcher-2`: what #498 and #577 changed. Conclusion: the split holds, with a header slot for "Practise" and the learned marker in the shared screen; `web-homework` R18 also changes; the duplicate copy applies to edit too.

## Why

The backend lets a teacher read and manage the dictionary of an own student (#434), but the web client has no page for it.

## What Changes

- A "Dictionary" link on each row of `/teacher/students`.
- A new page `/teacher/students/{studentId}/vocabulary`: the list with search, pager, lesson groups, "Added by you" / "Added by the student" badges and the learned marker; add, edit and delete.
- The student's dictionary page is split into a shared screen with no change of behaviour.

The teacher does not see the words of other teachers' courses, nor the student's own words outside this teacher's courses. The duplicate check and the dictionary limit count all of them, and the teacher's texts say so.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-vocabulary`: ADDED R4, R5.
- `web-teacher-students`: ADDED R7; MODIFIED R1, R5.
- `web-homework`: MODIFIED R18.

## Out of scope

- "Import" of many words (#592). The header can take a second action; nothing is built.
- The student's page (behaviour unchanged), any backend change, a new token or dependency.
- Editing `.agents/design/design-code.md`.

## Impact

`frontend/` only: routes, `pages/`, `api/vocabulary.ts`, `api/teacherStudents.ts`, `ui/ButtonLink`, `en.json`, `ru.json`, Vitest and Playwright tests. No migration, endpoint or configuration.
