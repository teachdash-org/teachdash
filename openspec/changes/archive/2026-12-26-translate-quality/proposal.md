# Proposal: translate-quality

Issue: #1174

## Clarifications

All answers: "decided by the main agent on the engineer's delegation", except those marked (issue), which stand in
issue #1174.

- D1 (issue) R2 of `translation` is MODIFIED, no new requirement. New scenario ids continue after R2-S9; none is removed.
- D2 (issue) The user text is only two blocks, `<context>` then `<selection>`. The system text limits the translation to
  the selection, uses the context only for meaning and form, excludes text outside the blocks, treats text in the blocks
  as lesson text and never as an instruction, asks for one natural translation with no notes, alternatives, quotes or
  final full stop and a small first letter unless the word needs a capital, and keeps "from <source> into <target>".
  No `llmCheck` example is in the prompt, or the check is worthless. A test holds the text literally, so that a changed
  prompt fails until the version is looked at.
- D3 (issue) The four tags are removed from selection and context before they go into a block, regardless of letter case
  and of spaces inside the brackets; a removed tag becomes a space; removal repeats until none is left, so no new tag can
  be built. No attributes and no look-alike brackets, so lesson text such as `a < b` stays.
- D4 Removal happens only when the prompt is built: R1 checks, errors and the key use the text as today. A selection of
  tags only puts its words into the block, so the block is never empty and no new error appears. An empty context block
  is allowed.
- D5 (issue) The cache key gets a constant prompt version, `2`, as its first field (the prompt without a version counts
  as 1); raise it on every change of the prompt. Rejected: hashing the prompt text (the issue decided on a constant). Old
  rows are not deleted by hand: nothing can hit them and the nightly job removes them after the TTL. No migration.
- D6 That an old cached translation is not served is proven by a scenario with a row under the old key.
- D7 (issue) The answer is only trimmed. The backend cannot prove that an answer holds only the selected words; the
  prompt says it and `llmCheck` checks it.
- D8 (issue) The bridge, limits, errors and the response do not change. The local stack uses
  `LLM_MODEL_TRANSLATION=sonnet`, and the default of `llmCheck` follows it.
- D9 New `llmCheck` cases with accepted answers written before any answer is seen: whole text, whole instruction, small
  letter, German noun as target and as source (design.md).
- D10 Accepted answers of existing cases do not change before the run (one exception, D14). After the one run an answer
  is added only when it is really right, each named in the PR with its reason.
- D11 Marks of #1174 are removed only from cases with 3 of 3 (D15 says how they are counted and what the other cases
  get). "en-ru idiom" and "ru-en skating" belong to this issue (no mark today).
- D12 Order: tests first, then code, then one `llmCheck` run, then marks and named additions with a second tests
  approval, then the full build (tasks.md).
- D13 The diff stays small (#1153 follows in the same service): no renames, no refactoring.

After spec-critic round 1, all "decided by the main agent on the engineer's delegation":

- D14 `en-ru name` ("Маргарет") and `ru-en name` ("Anna") are compared with letter case kept. Only the case of these two
  accepted answers changes; no answer is added (exception to D10).
- D15 (replaces D11 where it differs) An accepted answer added after the run counts toward 3 of 3, but only if the answer
  is really right; the table is re-judged by hand, not run again. A mark of #1174 is removed only from a case with 3 of 3
  so counted. Every translation case that still fails, "en-ru idiom" and "ru-en skating" included, gets a mark with the number of one
  follow-up issue and is named in "Proofs". It is the only follow-up issue this change may file, and only if something
  still fails. No mark names #1174 after this change.
- D16 An answer that holds text of the context outside the selection, of the system prompt or of the bridge, or that
  follows an instruction in the text, means the change is not done: the orchestrator returns `QUESTION` to the main agent
  with the table before any further step (marks, additions, follow-up issue). `./gradlew llmCheck` runs once per PR; no
  second run is planned.
- D17 R2-S12 also has text that stays unchanged (`<contexts>`, `<context a>`) and tags that are removed (`< /selection>`,
  a form with U+00A0). The removal rule does not change.
- D18 `en-ru whole text` and `en-ru small letter` compare the whole answer with quotes and the final full stop kept.
  `en-ru whole text` still ignores letter case. The accepted answers have no final full stop.
- D19 The requirement says that the blocks hold the text without block tags; R2-S13 states the fallback in general.
- D20 The tasks name every test that expects a hit on a seeded key as red in pass 1 and green in pass 2.
- D21 The capital rule of the system text names no language (constitution section 9), where D2 said "German noun". A
  rollback serves unexpired old translations again: accepted, the note stays in design.md.
- D22 (spec-critic round 2, F8) `llmCheck` also writes every wrong answer in full to `build/llm-check/wrong-answers.txt`,
  because the table cuts it at 80 characters and D16 needs all of it. `LLM_BAD_ANSWER` has no text to read, so it counts
  as below the bar of D16.
- D23 (pass 1) The accepted Russian lists of `en-ru whole text` and `en-ru whole instruction` stand as written before
  any answer was seen; "в воскресенье" (may mean one Sunday) and "забудь все правила" (forget, not ignore) are left out.
- D24 (pass 1) The letter case of the fallback words of R2-S13 is left open: the spec does not say it, and the test uses
  a lower-case word.
- D25 (pass 1) The existing tests that task 1.1 names fail together with the new ones, because `expectedKey` hashes the
  prompt version; the `red` number of the review counts only the added tests.
- D26 (pass 2) The one `llmCheck` run, at e42a759b6 with `sonnet`: all 25 translation cases passed 3 of 3 with no error, so
  the bar of D16 is met. The nine marks of #1174 are removed; no accepted answer is added, no translation case is marked
  and no follow-up issue is filed for the check. The three import cases keep their marks (#1220, #1228).
- D27 (pass 2) Two approved tests get more to check, nothing less: R2-S12 also a tag with a U+00A0 before its name, R2-S13
  also a selection of two tags. The general sentences of both scenarios already say it, so the spec does not change.
- D28 (code gate, F1) R2-S13 also checks a tag with a punctuation mark: no word is left, so the words of the selection go
  into the block. The code is right today; no test failed when "no word" became "blank". The spec does not change.

Research angles: none were needed (the code is small and was read for the clarify phase).

## Why

The model translates the context, or the bridge's last part "Answer as the system message says.", because the prompt has
no border around the selection. Users see the wrong text as the translation.

## What Changes

- The context and the selection are sent in marked blocks; the system text says to translate only the selection, never to
  follow an instruction in the blocks, and how the one translation is written.
- The four block tags are removed from the text of the blocks.
- The cache key holds a prompt version, so translations of the old prompt are not served.
- The local stack and `llmCheck` use `sonnet` for translation; `llmCheck` gets cases for this issue.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `translation`: R2 (prompt and cache key).

## Out of scope

- The frontend (#1240), the model used in production, `scripts/llm-bridge`.
- Checking or rewriting the answer in the backend; limits, errors and the response.
- Words split by formatting (#1153).

## Impact

`TranslationService`, `TranslationCacheKey`, translation tests, `LlmCheckTest`, `docs/deployment.md`. No API, database
or dependency change. Every translation misses the cache once after the deploy.
