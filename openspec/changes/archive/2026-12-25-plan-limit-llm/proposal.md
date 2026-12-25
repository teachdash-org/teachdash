# Proposal: plan-limit-llm (#462)

## Why

Every teacher has a plan with a daily LLM limit (`plans` R1, R4), but the limit that stops a call is still one configured number for all teachers. The tier must decide it, and the plan view must show how much of it is used today.

## Clarifications

Every decision below is **decided by the main agent on the engineer's delegation**.

- D1 `LLM_DAILY_TOKENS_TEACHER` and `teachdash.llm.daily-tokens.teacher` are removed (issue). An environment that still sets it, even to -1, starts and the value changes nothing. `docs/deployment.md` says so. **Engineer must look:** a deployment that set it (for example 0) loses that limit.
- D2 **Engineer must look:** approved tests of `llm` R5 change. A teacher's limit can no longer be 0, because the issue removes the property, so R5-S8's THEN for the teacher changes from 429 to reaching the provider; its 0 limits are the student and the global ones. A tier is never 5000000000, so R5-S10 checks that exact boundary with a student, and the 32-bit wrap with a teacher (4294967296 tokens, which a 32-bit sum reads as 0).
- D3 **Engineer must look:** all existing teachers are on `pro` (V46), so their limit goes from 200000 to 2000000 tokens a day, while the global cap stays 10000000: five teachers can use it up for everyone.
- D4 Requirements modified beyond the issue's list: `plans` R1, R3, R4 and `llm` R5, R6. They do not count for the size limit. Reason: exact bodies, the removed property, and "200000" for a teacher is now true only on `free`.
- D5 `plans` R1-S1: the comparison with the configured teacher default is impossible once the property is gone. It becomes "its daily LLM tokens are 200000" (a literal, so the assertion stays); the media comparison stays (#461 owns it).
- D6 The limit is read from the store on every check (`PlanService.limitsOf`, no cache). A tier change never resets used tokens. Upgrade: the next call passes. Downgrade to or below the tokens used: the next call gets 429, `Retry-After` to UTC midnight. After midnight the new tier's full limit.
- D7 A call that already passed the check when the tier changes ends normally and is recorded; the `PUT` does not wait for it. The check is deliberately not atomic: tokens are known only after the answer, and holding a lock or transaction across a provider call of up to minutes would block; so there is no lock and no lock test.
- D8 No stored plan: the default tier (`free`, 200000) gives the limit; the admin's view shows the `free` values and the teacher's real `llmTokensToday`.
- D9 A `validUntil` in the past changes no limit today (`plans` R4); #463 owns expiry. A scenario proves the call limit stays that of `pro`.
- D10 A deactivated teacher cannot sign in, so makes no calls (`llm` R5: `active` is the caller's check; unchanged). The admin's view still shows the tokens recorded today; plan and tokens are kept on reactivation.
- D11 Students keep `teachdash.llm.daily-tokens.student` whatever tier their teacher is on; the admin has no user limit. Student tokens never count for the teacher.
- D12 `usage.llmTokensToday` is the input plus output tokens of the teacher's own `llm_usage` rows of the current UTC day of the application clock, equal to `usedTokens` of `GET /api/llm/usage`; not capped at the limit; 0 without rows; a JSON integer above 32 bits. It is in all three answers: teacher `GET`, admin `GET`, admin `PUT`. Last field of `usage`.
- D13 No page or import limit per tier (issue). Extraction spends the teacher's budget: proven over HTTP at the tier's limit.
- D14 429 `LLM_LIMIT_REACHED`, its order before 503 `LLM_BUDGET_EXHAUSTED` and `LLM_UNAVAILABLE`, and the logs stay as they are. Nothing new is logged: no tier, limit or token count.
- D15 External calls: no new one; the provider's timeouts are `llm`'s. Input: no new request field, so no new malformed-input, control-character or date cases; `PUT` validation is unchanged (`plans` R3).
- D16 `LlmLimits` gets `PlanService` (`llm` uses `plans`, no cycle); `LlmUsageService` gets a method that returns the user's tokens of today, used by `today()` and by `TeacherPlanOverviewService` (`teacherplans` uses `llm`), so the view makes no user or limit lookup. The view's numbers are separate reads, not one snapshot, as today.
- D17 No migration; the index `llm_usage(user_id, created_at)` exists (V37).
- D18 No frontend file changes: nothing there reads these endpoints.

### Research

One angle, from the code, specs and configuration at `origin/main`; nothing was run.

- Limit, view and tests: the limit is read in one place (`LlmLimits.dailyTokens`), for the check and for `GET /api/llm/usage`; `PlanService.limitsOf` exists and has no production caller yet; no migration is needed; `llm` R5 must change too, which the issue does not say; existing tests whose teachers are on `pro` or which read the removed property must change.

## What Changes

- **BREAKING** (deployment): a teacher's daily LLM limit is that of the teacher's tier; `LLM_DAILY_TOKENS_TEACHER` is removed.
- The three plan view answers gain `usage.llmTokensToday`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plans`: adds R10 (a teacher's LLM limit comes from the tier) and R11 (the plan view shows today's LLM use); modifies R1 (S1), R3 (bodies of S1 and S9), R4 (body of S1) and R5 (the usage object).
- `llm`: modifies R5 (the teacher's limit is the tier's) and R6 (the scenarios name the teacher's tier).

## Out of Scope

- A page or import limit per tier; the media quota (#461), the student limit (#460) and expiry (#463).
- A change of the student limit, the global cap or the admin's lack of a limit.
- A reservation of tokens before a call, and any screen.

## Impact

- Backend packages `llm` and `teacherplans`; no migration, no new dependency.
- `docs/deployment.md`, `.env.example` and `infra/docker-compose.yml` lose `LLM_DAILY_TOKENS_TEACHER`.
- No frontend change.
