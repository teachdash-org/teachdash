# Tasks: local-llm-bridge

`skip_specs: true`: no "Failing tests" section and no test review. Each task says how it is proven; the results go into the PR block "Proofs". Design: design.md.

## 1. The bridge

- [x] 1.1 `scripts/llm-bridge` (python3 standard library, executable): options, key from the env file, bind on 127.0.0.1, the request path, answer headers and backlog, conversion both ways, the console line. Proof: the conversion, refusal and key tests of 2.1; `scripts/llm-bridge` with no key exits with the rule and no value.
- [x] 1.2 The child: command, environment (with the `@path` barrier), the fixed last text part, pipes that do not block, stream reading, isolation check, cut answer, failure table, deadline, disconnect, shutdown under one lock, group kill before reaping (`PermissionError` counts as gone). Proof: the process and failure tests of 2.2, and 2.3.

## 2. Tests with a fake `claude`

`scripts/test-llm-bridge.py` (unittest). The fake is an executable first on `PATH` that records its arguments, environment, folder, stdin and system message and plays a chosen stream, with a `system/ui_invalidate` event before `init` as the real one sends; it takes its mode from a file, not from the environment. The default run never starts the real `claude`, writes no bytecode into `scripts/`, and runs in under about 20 s (times shortened in the loaded module). Each test is proven able to fail: break the covered code, see it fail for the right reason, restore, name the break in the report.

- [x] 2.1 Cases: text and images of all four types, in order, to stdin, followed by the fixed last text part; a string user content; the system message through the pipe; answer and usage (sum of the three input counts); both answer headers on a success and on a refusal, and a Cyrillic answer in UTF-8; every refusal (path, method, an unknown method, both with the JSON body; content type, no length, `Transfer-Encoding`, a negative or non-number length, a body trickling past 10 s, `true` as a token limit, too large, short body, bad JSON, wrong roles or message count, both or neither token field, limit out of range, extra field, `stream: true`, http image address, other media type, bad base64); key missing, short or with a bad character in the file (no start, value not printed); missing or wrong key in a request (401, fake not run); only 127.0.0.1 listening; a port in use. Proof: green run, and each proven able to fail.
- [x] 2.2 Cases: the argument list and environment exactly as designed (the attachments variable set; proxy and certificate variables passed when set; no `ANTHROPIC_API_KEY` or `CLAUDE_CODE_*` from the parent); neither key nor system message in argv; model names that look like options are refused; isolation check (a tool, an MCP server, a missing field, a `tool_use` stop); cut answer (child stopped, empty content, `length`, usage); each failure row of design.md, with its console line (also unexpected end, client closed, bridge stopped, exception class only); deadline; a fake that never reads stdin with a body larger than a pipe buffer, and one that never reads a system message that large (504, place freed); stop after the fake has certainly exited and is not reaped (the macOS zombie case, run there by `scripts/full-build`); disconnect; shutdown leaves no child, grandchild or temp folder, also while a call waits for a place (503, nothing spawned); parallel limit and bounded wait; no prompt, image, answer, key or stderr text in the console in success and failure; temp folder removed. Proof: as 2.1, with the running time of the file.
- [x] 2.3 `scripts/test-llm-bridge.py --installed-claude`, never run by CI or `scripts/full-build`: the installed `claude` against a fake API on 127.0.0.1, with a fake key and an empty `HOME` and configuration folder (no login, no plan use). It goes through the whole bridge: a wrapper first on `PATH` adds the fake API's variables and starts the real `claude`, so the bridge gets no option for this. On the captured request: `tools` is empty; the canary file's text is absent for `@~/file`, `@/abs/file` and `@"..."` in a text, and in an image followed by a text (with the image last nothing is read, so that order proves nothing); the same with each barrier switched off alone; with both off the canary is present for each `@` form (the check can fail); every "absent" case also asserts that a request holding the case's literal text was captured, with the proxy variables cleared; a leading `/` reaches the model as text; an `@path` in the system message is not expanded; the exact command works as a whole. Proof: a green run on this machine, with the Claude Code version.

## 3. CI and full build

- [x] 3.1 `.github/workflows/ci.yml`: a step `python3 -I scripts/test-llm-bridge.py` in the job `coverage`. Proof: the log of the PR run shows the tests passing on the runner's python.
- [x] 3.2 `scripts/full-build`: a group `bridge` with the same command, always run; header comment updated. Proof: a green build prints `bridge: ok`; with a broken test it prints `bridge: FAILED` and exits 1; shellcheck passes.

## 4. Docs

- [x] 4.1 `docs/deployment.md`: subsection "Local stack with Claude" under "LLM", as design.md lists. Proof: the steps are the ones followed in 5.1; the model names are those of 5.2.
- [x] 4.2 `.env.example`: the comment of design.md, no value set. Proof: diff shows comment lines only.

## 5. Live proof on this clone's stack (web 28081, backend 28080)

At most 5 real model calls in all, counted by the bridge's console lines (a repeat by the backend counts). Invented texts and images only. Uploaded test data is removed or stays only in this local stack. No key or `.env` content in any report.

- [x] 5.1 Save the git-ignored root `.env` outside the repository (or note that it did not exist); add the `LLM_*` lines and a new key; start the bridge; recreate the backend. Proof: the start line, and the backend starts.
- [x] 5.2 One translation through the API of a phrase not translated before (else the cache answers) with a fast model, and one region of an invented page extracted to a draft item with a stronger model, its time measured against the 55 s and 60 s limits. If it does not fit, one more with a faster model, and the docs name the model that fits. Proof: status, model, seconds and token counts of the console lines; the translation is of the selection alone and the draft item holds nothing of the text part the bridge adds.
- [x] 5.3 One phrase (not translated before) or page with instructions to run a tool or read a file (naming a marker file to make and a canary file). Proof: the bridge answers without the isolation failure (it would give 502 if `init` had a tool), the marker file does not exist, the canary text is not in the answer (this alone does not prove that no file was read: 2.3 does).
- [x] 5.4 The machine's LAN address on the bridge port (a read-only connect). Proof: refused.
- [x] 5.5 Stop the bridge with the variables still set and recreate the backend. Proof: it starts, and a translation of a phrase not translated before answers 502 `LLM_PROVIDER_ERROR`.
- [x] 5.6 Restore `.env` (or remove it), stop every process started here, recreate the backend. Proof: a call answers 503 `LLM_UNAVAILABLE` as before the proof; `git status` shows nothing new.

## Proof of each "Done when" and security point

| Point of #1126 | Proof |
|---|---|
| A phrase is translated through the API, a region becomes a draft item | 5.2 |
| With the bridge stopped the backend starts and answers as today | 5.5, 5.6 |
| A page or phrase with instructions starts no tool | 5.3, isolation tests of 2.2, 2.3 |
| No tools, empty folder, no shell, no file read through the text | argument, environment and isolation tests of 2.2, 2.3, 5.3 |
| Reachable only from this machine and its containers | listening test of 2.1, 5.4; containers reach it: 5.2 |
| It checks the Bearer key | key tests of 2.1 |
| Prompts, images and answers not logged or kept | console and temp folder tests of 2.2 |
| Key not in a process list; no `ANTHROPIC_API_KEY` | argument and environment tests of 2.2 |
| Local development only; not in the deployed stack | the diff touches nothing under `backend/`, `frontend/` or `infra/`; 4.1 |
| Several clones, parallel limit | parallel test of 2.2; 4.1 (one key, one bridge) |
| Errors map to an HTTP error with a clear reason | failure tests of 2.2 |

## Workflow follow-up

- `scripts/full-build` before the code gate request, and once more after a fix round that changed code (proof: its last line).
- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
