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
- D10 Accepted answers of existing cases do not change before the run. After the one run an answer is added only when it
  is really right, each named in the PR with its reason.
- D11 Marks of #1174 are removed only from cases with 3 of 3 in that run. "en-ru idiom" and "ru-en skating" belong to
  this issue (no mark today).
- D12 Order: tests first, then code, then one `llmCheck` run, then marks and named additions with a second tests
  approval, then the full build (tasks.md).
- D13 The diff stays small (#1153 follows in the same service): no renames, no refactoring.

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
