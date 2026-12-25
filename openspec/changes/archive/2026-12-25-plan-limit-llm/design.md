# Design: plan-limit-llm

## Context

`LlmLimits.dailyTokens(user)` gives the configured number of the role; `LlmUsageService.check` and `today` call it. Its spending callers are translation and import extraction. `PlanService.limitsOf(teacherId)` gives the stored tier, else the default tier. Decisions D1-D18 are in proposal.md.

## Goals / Non-Goals

Goals: the teacher's limit comes from the tier at each call; the plan view shows today's tokens. Non-goals: an atomic limit, any cache, any new log line, any screen.

No migration and no new dependency. The index `llm_usage(user_id, created_at)` exists (V37).

## Decisions

### The limit (D6, D16)

`LlmLimits` gets `PlanService`. For `TEACHER` it returns `limitsOf(user.getId()).llmDailyTokens()`; `STUDENT` stays configured and `ADMIN` empty. `llm` then uses `plans`, which imports only itself, so there is no cycle. `LlmLimitProperties.DailyTokens` loses `teacher`.

`limitsOf` makes two reads (the teacher's plan code, then the tiers). An admin's change between them, or between the limit and the sum of tokens, gives the old or the new tier; both are valid at that moment. Tiers themselves do not change at run time.

### No lock (D7)

`check` stays outside any transaction. Tokens are known only after the answer, and a lock or transaction held across a provider call of up to minutes would block the admin's `PUT` and other calls. So a tier change applies at the next check, calls that passed earlier end and are recorded, and calls running at once can all pass, as today. There is no lock, so there is no lock test. Removing a student or deactivating a teacher changes nothing here: the check reads no enrolment, and `active` is the caller's check.

### The view (D12, D16)

`LlmUsageService` gets a method that returns a user's tokens of the current UTC day; `today()` uses it, and so does `TeacherPlanOverviewService`, which makes no user or limit lookup for it (`teacherplans` uses `llm`; nothing uses `teacherplans`). `TeacherPlanOverview` and `TeacherPlanView.Usage` get `llmTokensToday` (`long`) as the last field. The sum is already `bigint`. The view's numbers are separate reads, not one snapshot.

### Errors, logs, input (D14, D15)

The status codes, their order and the log statements are unchanged; no tier, limit or token count is logged. There is no new request field and no new external call.

### Alternatives rejected

- A cache of limits: a tier change would not apply at the next call, and two indexed reads are cheap beside a provider call.
- A reservation of tokens before a call: the count is unknown until the answer, so it needs an estimate, a release on every failure and a lock.
- Keeping `LLM_DAILY_TOKENS_TEACHER` as an override: two sources of one limit, and it would hide the tier.

## Configuration and docs

`teachdash.llm.daily-tokens.teacher` leaves `application.properties`. `LLM_DAILY_TOKENS_TEACHER` leaves `.env.example` (and its comment) and `infra/docker-compose.yml`. In `docs/deployment.md` its table row is replaced by text that says: the teacher's tier decides the daily token limit (`free` 200000, `standard` 500000, `pro` 2000000); existing and new teachers are on `pro`; the admin changes a tier with `PUT /api/admin/teachers/{id}/plan`; no tier blocks a teacher completely (deactivate the teacher for that); and `LLM_DAILY_TOKENS_TEACHER` no longer does anything. None of these files is permission-guarded.

## Risks / Trade-offs

- [D1: a deployment that set the teacher variable, for example to 0, loses that limit] → `docs/deployment.md` says so and the PR lists it for the engineer; the student limit and the global cap remain.
- [D3: every existing teacher is on `pro`, so the limit goes from 200000 to 2000000 while the global cap stays 10000000; five teachers can use it up for everyone] → the PR lists it; `LLM_GLOBAL_DAILY_TOKENS` or a lower tier per teacher are the levers.
- [Calls running at the same time can pass a lowered limit] → accepted (D7); the next check sees their rows.

## Migration Plan

Deploy as usual; the new limits apply at once. Rollback is the previous image, which reads the variable again; no data changes.
