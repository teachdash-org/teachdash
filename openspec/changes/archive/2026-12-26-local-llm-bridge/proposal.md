# Proposal: local-llm-bridge (#1126)

## Clarifications

Unattended run. The owner asked for the change on 2026-12-25: the local stack uses Claude through the Claude Code login of his machine; text and images only; few and short test calls; the bridge never listens on the network; no paid provider and no key. D1-D11 were decided by the main agent on the engineer's delegation. O1-O14 were taken by the orchestrator in the unattended run under them, O15-O25 after the first spec critic round, O26-O33 after the implementation and the first code review, O34 after the second. No question is open.

### The issue's "To decide in the proposal"

1. How do images reach `claude -p` with all tools off? As base64 blocks in a `stream-json` message on stdin (tried). Only `data:` URIs of png, jpeg, gif and webp are accepted and the bridge never fetches an address. A temporary file read by the Read tool was rejected: it needs a tool on. `claude` can also read a file without a tool, by `@path` in the text; the bridge switches that off (O15).
2. How does the container reach the host under Colima? The bridge listens on 127.0.0.1 only, and `LLM_BASE_URL=http://host.docker.internal:11500/v1` in the root `.env` reaches it (tried on Colima: containers reach the listener, the machine's LAN address is refused). No compose change.
3. Speed: one `claude` process per call. Short calls with a fast model took 0.7 to 2.3 s (tried). An extraction of a real-size region with a stronger model is not measured yet; the live proof measures it. The bridge gives up at 55 s, below the backend's 60 s read timeout.
4. `max_tokens`: passed to `claude` with 4000 tokens of headroom for thinking; the bridge watches the stream, stops the process at the first `max_tokens` stop and answers with empty content and `finish_reason: "length"` (O5, O6).

### Decided by the main agent on the engineer's delegation

- D1. python3 standard library only, no new dependency. `scripts/llm-bridge`, its tests beside it with a fake `claude` executable, run by CI and `scripts/full-build`. CI never calls the real `claude`.
- D2. Listens on 127.0.0.1 only, one fixed default port that can be changed; no option for another address. Containers use `http://host.docker.internal:<port>`. No compose change.
- D3. Every local process and container can connect and all arrive from 127.0.0.1, so the Bearer key is the only gate: no start without a key of a sensible length, constant-time compare, 401 otherwise. The key is never printed and never in a process list. The docs say how to make one.
- D4. `claude -p` as an argument list, no shell, input through stdin (stream-json, images base64), a fresh empty folder, all tools off, the isolating flags of the research, an allow-list of environment variables, no saved session. Never `--bare` (it does not read the login). The model name is checked against a strict pattern.
- D5. `max_tokens`: headroom for thinking, watch the stream, stop the process at the limit.
- D6. A time limit below the backend's 60 s read timeout; the child and its group are killed on timeout, on client disconnect and on shutdown; a limit on parallel calls with a bounded wait, then 503; a limit on the body size.
- D7. Errors (no login, plan limit used up, unknown model, crash, unreadable output): an HTTP error with a neutral body and one clear console line. Never prompts, images, answers, the key or raw stderr of `claude`.
- D8. The account email leak: say whether it can be removed; if not, a known limit in the docs. Credential files are never copied, printed or read. The address is never stated.
- D9. Audio and video: only the decision, no code.
- D10. Docs: `.env.example` and a short section: one developer, own login, own local stack, never deployed or shared. The deployed stack does not contain it.
- D11. With the bridge stopped or the variables empty the backend starts and answers as today. No file of the production path changes.

### Taken by the orchestrator in the unattended run

- O1. The email leak cannot be removed with the login of this machine (tried against a local fake API with an invented account). `claude` puts the account's email address in front of the first user message when its configuration holds an account record; the settings and flags tried do not remove it, and an empty configuration folder removes the login too. So it is a known limit in the docs: the model sees the email address of the developer's own account, and an instruction on a page can make it write the address into an answer, which stays in the developer's own local database. The docs say not to publish a draft or a screenshot made with the bridge without reading it. The other way, and why it was rejected: design.md.
- O2. The system message goes through a pipe: `--system-prompt-file /dev/fd/<n>`, inherited descriptor (tried against the fake API). So it is neither in the process list nor on disk (the translation request itself is in stdin).
- O3. Key source: `LLM_API_KEY` in the root `.env` of the checkout the bridge is started from, the same line the backend uses. `--env-file <path>` for another file. Not an argument and not an environment variable. At least 32 characters of `[A-Za-z0-9._~+/=-]`, otherwise no start, with a message that names the rule, not the value. Docs: `openssl rand -hex 32`. Several clones: the same key in each `.env`, one bridge.
- O4. Port 11500 by default, `--port`. `--parallel` (default 3, 1 to 10). No other options. A port in use: a clear message that another bridge probably runs.
- O5. Cut answer: 200 with empty `content`, `finish_reason: "length"` and the real usage (reasoning: design.md).
- O6. Output limit sent to `claude` = the asked limit + 4000 for thinking (thinking cannot be turned off and counts), through `CLAUDE_CODE_MAX_OUTPUT_TOKENS`, with `--effort low`. The asked limit must be 1 to 32000. The bridge stops the child at the first `max_tokens` stop, because `claude` otherwise asks three more times. An answer can therefore be longer than asked by at most the unused headroom.
- O7. Time: one deadline of 55 s from the end of the request body. At most 15 s of it waiting for a free place (then 503 with `Retry-After`), the rest for the child (then 504). 10 s to read the request (O21). The backend sees a bridge 504 as `LLM_PROVIDER_ERROR`.
- O8. Body limit 8 MB (413); `Content-Length` required (411). `claude` caps stdin at 10 MB.
- O9. Fail closed on isolation: the bridge reads the `init` event and stops the child (502) unless `tools` and `mcp_servers` are present and empty; the same for a `tool_use` stop. So a later Claude Code version that ignores a flag gives an error, not a tool. This checks tools only; reading a file through the text is O15.
- O10. Accepted request: `POST /v1/chat/completions`, `application/json`, exactly one system message (string) and one user message (string or parts `text` and `image_url`), exactly one of the two token fields, `data:` URIs of png, jpeg, gif, webp in valid base64. Anything else, also `stream: true` or an http(s) image address, is 400. The bridge never fetches an address. The key is checked before the body is read.
- O11. Statuses: 400, 401, 404 (path, unknown model), 405, 411, 413, 415, 429 (plan limit), 502 (no login, crash, unreadable, refused, isolation), 503 (busy), 504 (time). The exact output of a really used-up plan limit is unconfirmed: the bridge accepts any of `api_error_status` 429, error `rate_limit`, a `rate_limit_event` with status `rejected`; anything else is the general failure line with the exit code, and an error code only when it matches `[a-z_]{1,40}`.
- O12. Console: one line per call, also a successful one (time, model, status, seconds, token counts, reason). stderr of `claude` goes to `/dev/null`; when there is no readable result the line says to run `claude -p hi` by hand. No tracebacks with content.
- O13. Child environment: HOME, PATH, USER, TMPDIR, LANG and CLAUDE_CONFIG_DIR (when set), the proxy and certificate variables of O23, plus the bridge's own settings: `CLAUDE_CODE_DISABLE_ATTACHMENTS=1` (O15), `CLAUDE_CODE_MAX_RETRIES=0`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`, `DISABLE_AUTOUPDATER=1`, `CLAUDE_CODE_MAX_OUTPUT_TOKENS`. `ANTHROPIC_API_KEY` never passes: it would silently replace the login.
- O14. `scripts/full-build` gets its own group `bridge`; CI one step in the job `coverage`. macOS and Linux with python3 3.9 or newer; the container address is for Colima and Docker Desktop, native Linux Docker is not covered.

### Taken after the first spec critic round (all findings accepted)

- O15. No file read through the text: `claude -p` reads `@path` in the last part, when that is a text, itself and sends the file to the model, without a tool. Two barriers: `CLAUDE_CODE_DISABLE_ATTACHMENTS=1`, and a fixed last text part "Answer as the system message says." added by the bridge, which also stops a leading `/` from running as a local command. Why two: each alone holds in the trial, and either may stop working in a later version.
- O16. `scripts/test-llm-bridge.py --installed-claude` checks this with the installed `claude` against a local fake API (no login, no plan use), never in CI or the full build; the docs say to run it again after a Claude Code update. Why: a fake `claude` cannot show what the real one does with its input, and a canary missing from an answer proves nothing.
- O17. `PermissionError` from `killpg` counts as "group gone": macOS raises it for a group with only a zombie, and good calls would fail.
- O18. Writing stdin and the system message never blocks the deadline, and stdout is drained while stopping: a child that does not read would hold a place for good.
- O19. Every answer sends `Connection: close` and `Content-Type: application/json`, listen backlog 64: idle pooled connections and a wrong charset would give false failures.
- O20. Rows for the cases that had none: unexpected end (502), client gone (no answer), shutdown (503), unexpected exception (500), any method or path (405 or 404 with the JSON body): none may look like a full answer or echo the request.
- O21. `Content-Length` is digits only, the body as a whole has 10 s, `Transfer-Encoding` is 411, `true` is not a token count: otherwise a read is unbounded.
- O22. Spawn, registry and reap under one lock, no spawn after shutdown began, exit after the handlers (at most 5 s): no orphan child or left folder.
- O23. The child also gets `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY` (and lower case) and `NODE_EXTRA_CA_CERTS` when set: without them the bridge fails behind a proxy where `claude` works by hand.
- O24. The live proof uses phrases not translated before: a cached answer does not reach the bridge.
- O25. An `@path` in the system message is not expanded (tried against the fake API), so the barriers cover the user parts only. The 10 s socket timeout also covers the request line and headers.

### Taken after the implementation and the first code review

- O26. The request line and headers have one deadline of 10 s as a whole (the 10 s per read of O25 let a trickling client stay for good). The number of connections is not capped: only this machine and its containers can connect, so it is a known limit.
- O27. A client that shuts its write side counts as closed: a forwarder may turn a container's close into that, and the backend's calls of the live proof were answered.
- O28. The temp folder is removed and the place freed before the answer is sent: a caller that has its answer finds nothing of the call left.
- O29. A failed `claude` gets 1 s to exit by itself, so that the exit code on the console is its own; only after a good `init`, and its lines are still checked: before that, or with a tool, nothing may go on running.
- O30. After a refusal with an unread body the bridge drains the socket for up to 1 s: closing with unread data resets the connection and the answer is lost.
- O31. A request line or headers that do not arrive get no answer and no console line: there is no request to answer.
- O32. A call that ends after the shutdown began answers 503: one rule for every call open at shutdown.
- O33. The model name is printed only when the whole body passed its rules, and `100 Continue` is sent only after the key and header checks: nothing unchecked is printed, and a refused body is not asked for.
- O34. The `--installed-claude` check does not know the per-user macOS file of managed settings; this goes to #1158 and is not fixed here. Why: the hand-written list was incomplete a second time, so the issue looks for a way without a list (the workflow's rule for a repeated class of finding). The bridge itself is not affected.

### Research

One angle, run unattended: can a standard-library bridge serve the backend's requests from `claude -p`, safely? Conclusion: yes. A 127.0.0.1 listener is reachable from containers, images work over `stream-json`, no tool starts. Four traps: `claude` reads `@path` in the text and sends the file (found by the spec critic), `claude` retries a cut answer itself, thinking counts against the output limit, and the model sees the account's email address.

## Why

No LLM provider is chosen, so translation and import answer 503 `LLM_UNAVAILABLE` in every local stack and nobody can try them by hand (#1126). The owner wants the local stack to use Claude through his Claude Code login, with no provider key.

## What Changes

- `scripts/llm-bridge`: a dev-only HTTP server on the developer's machine that answers `POST /v1/chat/completions` by running `claude -p` once per call, with no tools and no reading of files named in the text.
- `scripts/test-llm-bridge.py`: its tests with a fake `claude`, run by CI and `scripts/full-build`, and an `--installed-claude` check run by hand.
- `.env.example` and `docs/deployment.md`: how to start it, what to put in `.env`, what it is not for.
- Nothing in the product changes: the backend calls the bridge through its existing adapter and variables.

## Audio and video

Decision only, no code. Claude does not support audio or video input: the [models overview](https://platform.claude.com/docs/en/about-claude/models/overview) says "All current models support text and image input, text output", and the [build overview](https://platform.claude.com/docs/en/build-with-claude/overview) adds PDF support; neither lists audio or video. Audio later needs speech-to-text before the call, video a transcript plus frames; both need a change of `LlmClient`. Pronunciation cannot be judged from a transcript. The checking of students' answers is a product change with its own spec.

## Terms of use

The [terms of Claude Code](https://code.claude.com/docs/en/legal-and-compliance) allow ordinary individual use, say that developers should use API key authentication, and do not permit routing requests through plan credentials on behalf of other users. So the bridge is for one developer, with their own login, for their own local stack. It is never deployed or shared, and production uses a provider key.

## Out of scope

- Production use, the choice of the production provider and its quality (#438).
- The UI of translation (#497) and import (#501, #502, #503).
- The checking of students' answers, and audio and video.
- Native Linux Docker and Windows.

## Impact

- `scripts/llm-bridge` (new), `scripts/test-llm-bridge.py` (new), `.github/workflows/ci.yml`, `scripts/full-build`, `.env.example`, `docs/deployment.md`.
- Nothing under `backend/`, `frontend/` or `infra/`. No migration, no spec delta (`skip_specs: true`).
- No new dependency: python3 is already used by repository scripts; `claude` is the developer's own installed tool, needed only to run the bridge.
