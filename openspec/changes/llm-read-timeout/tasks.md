# Tasks

Changed existing tests change only their timeouts, no assertion. That is a run decision: log it in Clarifications and in the PR block "Decisions to check"; a fresh `reviewer` checks the test diff.

## 1. Failing tests

- [x] 1.1 Before changing anything, run the proof probe of design.md "Cost and proof" on the unchanged code (the three `HttpLlmClient*Test` classes, a fresh JVM per repetition, at least 20 JVMs; no other container touched); verify it shows at least one unexpected 504 or 502, raising the load until it does, and keep the result for the PR block "Proofs"
- [x] 1.2 `StubLlmServer`: the two reply options of design.md "Stub" (hold the rest of the body, break the connection; each after a flushed part of the body or after the headers only; the 4-argument uses of `Reply` keep compiling); verified by 1.4
- [x] 1.3 `LlmTestData` and the tests of design.md "Test timeouts": default 10 s, 2 s and 200 ms where the table says, held delay 30 s; verify that no assertion changed (diff) and that these tests pass
- [x] 1.4 Test `llm/R2-S12` in `HttpLlmClientErrorTest`; verify it fails today on the status of the first part (502 instead of 504)

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Fix (backend)

- [x] 3.1 `HttpLlmClient.send`: the elapsed-time check of design.md; verify `llm/R2-S12` and the llm tests pass
- [x] 3.2 Prove the tests can fail, restoring the code after each break: without the clock check the first part of `llm/R2-S12` fails; with every body failure a timeout its second part fails; with an error status also judged by the clock its third part fails; with no failure a timeout (check by type included) every test of the design.md table fails at its 504 expectation
- [x] 3.3 `docs/deployment.md`, the timeout sentence of the LLM section: the 60 s read timeout covers the whole call, from sending the request to the last byte of the answer
- [x] 3.4 Run the probe of 1.1 with the same load on the fixed code; verify no failure, and write both results to the PR block "Proofs" (`scripts/flow/pr-block proofs <file>`)
- [ ] 3.5 `scripts/full-build` once, green, before the code gate

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR (PR description has `Closes #1089`).
- Mark the PR ready for the final code owner review.
