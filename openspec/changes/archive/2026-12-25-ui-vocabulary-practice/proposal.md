# Practise the dictionary (issue #577)

## Clarifications

Unattended run: the questions were not asked. Numbers 1-7 and 9-11 below follow
`clarify.md` of the run; each is decided by the main agent on the engineer's delegation,
except those marked [orchestrator], which the orchestrator decided under it.

- 1. The researcher's D1-D14 and the recommendations of Q1-Q5 are accepted, decided by the main agent on the engineer's delegation. They are listed below.
- 2. "Try again" repeats the POST, as the issue says, although a right answer can be counted twice when the first answer was stored and its response got lost. Engineer must look. Backend follow-up: issue #1085 (milestone 14 Teaching comfort). Decided by the main agent on the engineer's delegation.
- 3. The summary promises nothing about missed words coming first: the backend serves never-practised words before them. A deviation from the issue's text. Engineer must look. Decided by the main agent on the engineer's delegation.
- 4. [orchestrator] The Dictionary link stays current on `/student/vocabulary/practice`, like other nested routes. `web-client` R36 (S29, S34), R47 and R48 stay true, so `web-client` is not modified; the behaviour is a scenario of `web-vocabulary` R6.
- 5. `web-vocabulary` R3 is modified (only the Tab order of S1: "Practise" before "Add word"); R6, R7, R8 and R9 are added (the limit of 4). R4-R5 are left free for #499. Decided by the main agent on the engineer's delegation.
- 6. Exact `design-code.md` texts go only into the PR block "Decisions to check"; `.agents/design/` is not edited. Decided by the main agent on the engineer's delegation.
- 7. A small task corrects the comments in `frontend/src/moreMenu.test.tsx`, `frontend/src/ui/Rail.test.tsx` and `frontend/e2e/fixtures/rail.tsx` that say the real role lists are too short for "More" (false since #498). No assertion changes. Decided by the main agent on the engineer's delegation.
- 8. [orchestrator] Deviations from the issue's text: the pair label is "English – Russian (12 words, 3 learned)", not "English to Russian"; visible and visually hidden text instead of `aria-label` on the badge; keys 1-4 work only while focus is in the question group (WCAG 2.1.4); a 404 is not silent, it shows a neutral line; a POST 409 returns to the start with the choice hint; "Practise" is enabled by the unsearched total.
- 9. [orchestrator] While the unsearched total is not known, "Practise" is enabled when a search is active and disabled without a hint when nothing has loaded. No extra request.
- 10. [orchestrator] The learned marker is a small component of its own, so #499 can reuse it. Nothing else is built for #499 or #592.
- 11. [orchestrator] One smoke test runs against the real backend beside the `page.route` mocks.

Decisions on spec critic round 1, by the orchestrator under the same delegation:

- 12. The spec writer's choices of the first draft are confirmed, except where a line below changes them.
- 13. No change of `ui/Button.tsx`. A pressed "Start", "Practise again", "Check", "Try again" or option uses the native `busy` of `Button` (disabled, `aria-busy`, busy label); the other three options use `ariaDisabled` (variant secondary). Before the button is disabled the page moves focus: option or "Try again" in CHOOSE to the question group; "Check" or "Try again" in TYPE to the input (read-only while pending); "Start" and its "Try again" to the h1; "Practise again" and its "Try again" to the summary heading. After a failure focus goes to "Try again" (answer) or to the pressed button (Start, Practise again).
- 14. A repeated (held) Enter or Space does nothing anywhere on the practice page.
- 15. When the chosen pair is missing from the returned `pairs` and others remain, the start view shows with the first pair of the response selected and its numbers, no error, focus on the h1.
- 16. The skip line stands in an always-rendered `role="status"`.
- 17. Mode and pair are held (disabled) while "Start" is pending.
- 18. A late answer is matched by session and task position, never by entry id.
- 19. A 200 without a valid result is a failure with "Try again", like a 5xx.
- 20. When every task of the batch answered 404, no "0 of 0" summary: the start view is loaded again (a new GET) with the skip line, focus on the h1. "End session" with only skips and no answer goes to the start view without a request.
- 21. "A search is active" means the search of the shown `total`; the "Practise" hint shows only when "Add word" is enabled.
- 22. One change although it touches the dictionary page too: the button and the marker are the entry and the result of the same flow, and the issue asks for them together.

Decisions taken during implementation, by the orchestrator under the same delegation:

- 23. [orchestrator] `ui/Select` got an optional `wrapValue`: a closed native select cuts a long pair label at 360 px, which R6-S14 forbids. The label is drawn over the select's transparent text, `aria-hidden`; the select keeps its accessible value; other selects do not change.
- 24. [orchestrator] `useVocabularyList` returns the URL's `q` as `query`: while no list is shown, it decides whether a search is active (number 9 needs it); once a list is shown, the search of the shown `total` decides (number 21).
- 25. [orchestrator] "Check" and "Next" are full width on phones (R7-S20) through a layout wrapper in `ui/PracticeTask`, not through `Button fullWidth`: `web-client` R27-S9 keeps that variant for the lone submits of login, set-password and join, and its test is unchanged. Engineer must look: whether R27-S9 should name the practice page instead.
- 26. [orchestrator] After a batch in which every task answered 404, the start view is as on arrival: the default pair, "Choose the translation" selected, and the block of choosing cleared.
- 27. [orchestrator] No e2e test walks the Tab order of the dictionary page, so only the Vitest test of R3-S1 changed (tasks.md 1.2).
- 28. [orchestrator] Two wordings change after the spec approval. The skip line reads "The previous word was deleted, so it was skipped." («Предыдущее слово удалено, поэтому пропущено.»), because "This word" read as the word being asked (visual review F4). The hint "Add at least 4 words with different translations." ends with a full stop in both languages, as the sibling hint does (F5); the hint in the issue has none. Only the text changes; no behaviour or check gets weaker.
- 29. [orchestrator] `ui/StatusBadge` got an optional `alignBaseline`, used only by the learned marker and the teacher badge of the dictionary row: their text stood 3-4 px above the baseline of the word. Badges on other pages do not change here.
- 30. [orchestrator] After a late 404 (R7-S14) the summary heading or the h1 does not take focus the person moved out of the question (the answer controls and "End session") during the request; it stays there. Found by the code review.

Research decisions (accepted by number 1):

- D1. The mode is two radios and a primary "Start".
- D2. A select "Languages", only with two or more pairs.
- D3. Choosing the translation is disabled after a 409 on "Start"; "Type the word" is selected and focused; a pair change resets it. Pairs are read with `mode=TYPE`.
- D4. Keys 1-4 are handled on the question group, which takes focus on each new task; muted `aria-hidden` digits show on devices that can hover.
- D5. In the feedback the options are a static list with an icon on the chosen one; the page matches no option to `expected`.
- D6. One `role="status"` block, always rendered, holds the visible result and the expected word.
- D7. "End session" shows the summary of the answers given; with none it goes to the start view. No confirmation.
- D8. An empty or white-space-only "Check" shows a field error and sends nothing; the value is sent untouched, with `autocorrect="off"` too.
- D9. A 404 skips the task with a neutral line; the counter keeps its total; on the last task the summary follows.
- D10. A network error or 5xx shows the error with "Try again" under the kept answer; a 409 goes to the start view; other 4xx show the server text with the retry kept.
- D11. "Practise" is a quiet `play` link left of "Add word"; disabled as in numbers 8 and 9.
- D12. The marker is a success badge "Learned", or muted text "2 of 3" with a hidden "Practice:".
- D13. The hint "Add a word to start practising." only for an empty dictionary, and not when the "Add word" hint shows.
- D14. No state in the URL: the session is lost on reload.
- Q1. Accepted as number 2. Q2: the label "Practise again" stays, with no promise (number 3). Q3: number 4. Q4: number 6. Q5: number 11.

## Research angles

Unattended run; one angle.

1. `frontend-researcher`: contract, behaviour, design questions, visual plan and copy. Conclusion: one change with 4 added requirements, one route with four views, no new dependency or token; the issue is wrong on "missed words first" (number 3), a retry can count twice (number 2), and the new header button changes the Tab order of `web-vocabulary` R3-S1.

## Why

A student keeps words in the dictionary (#498) but cannot practise them. The backend
trainer (#576) is on `main`; this change gives it a page.

## What Changes

- A student route `/student/vocabulary/practice`: mode and language pair, one task at a time with the backend's result, and a summary.
- On the dictionary page: a "Practise" button and a learned marker on each row.
- The Dictionary navigation link stays current on the new route.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-vocabulary`: R3 (the Tab order of R3-S1); added R6 (start), R7 (questions and feedback), R8 (summary), R9 (learned marker).

## Impact

- `frontend/` only: a page, a few `ui/` components, an optional `wrapValue` of `ui/Select`, two calls in the vocabulary API module, the rail rule, the route, `en` and `ru` strings, tests.
- No backend change, no migration, no new dependency, token or icon.

## Out of scope

- A timer, a score table, sound, reset of progress, practice for the teacher.
- The teacher's view (#499) and import (#592).
- An idempotency key for practice answers (#1085).
- Edits of `.agents/design/`.
