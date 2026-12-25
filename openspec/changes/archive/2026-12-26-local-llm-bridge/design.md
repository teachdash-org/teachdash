# Design: local-llm-bridge

UI design: none, no product code changes. No Flyway migration. No new dependency (python3 standard library; `claude` is the developer's installed tool).

## Context

See proposal.md, "Why". The caller is `HttpLlmClient`; it does not change. "Tried" below means run during the research (Claude Code 2.1.358, Colima, python3 3.9.6), partly against a local fake API.

## Goals / Non-Goals

Goals: one command, `scripts/llm-bridge`; the backend's LLM calls answer from Claude on a local stack; untrusted input cannot start a tool or make `claude` read a file; nothing of a call is kept or printed.

Non-goals: streaming, other endpoints (model list, health), a general OpenAI-compatible server, `response_format`, temperature, conversation history, running as a service or in a container, any use in a deployed stack.

## Wire contract (against `HttpLlmClient`)

Request: `POST {LLM_BASE_URL}/chat/completions` over HTTP/1.1 with `Content-Type: application/json` and `Authorization: Bearer <LLM_API_KEY>`. With `LLM_BASE_URL=http://host.docker.internal:11500/v1` the path is `/v1/chat/completions`.

```
{"model": "...", "max_tokens" | "max_completion_tokens": n,
 "messages": [{"role": "system", "content": "..."},
              {"role": "user", "content": [{"type": "text", "text": "..."},
                 {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,..."}}]}]}
```

Answer (200): `{"choices": [{"message": {"role": "assistant", "content": "..."}, "finish_reason": "stop" | "length"}], "usage": {"prompt_tokens": p, "completion_tokens": c}}`. `p` is the sum of `input_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens` (`input_tokens` alone was 2 in a trial); `c` is `output_tokens`, thinking included, so thinking counts against the app's daily limits. Both are non-negative integers.

What the backend does with it: it needs `usage` and a non-blank `content`; it never reads `finish_reason`; every non-2xx is 502 `LLM_PROVIDER_ERROR` with the body discarded; only its own timeout is 504 `LLM_TIMEOUT` (connect 5 s, read 60 s). It repeats a call once, only when the feature's validator rejects the answer, so one backend call can be two bridge calls.

Every error answer of the bridge has a fixed neutral JSON body (`{"error": {"message": "..."}}`) with no part of the request, the answer or `claude`'s output; python's own HTML error pages, which echo the request, are never sent.

Every answer sends `Connection: close` and `Content-Type: application/json` (UTF-8). Without the first, the backend would pool connections the bridge closes when idle (a POST on one is not repeated: 502); without the second it may decode non-ASCII text wrongly.

## Request path, in order

The request line and headers must arrive within 10 s as a whole, counted from the accepted connection; otherwise the connection is closed with no answer and no console line.

1. Method and path: any method on another path is 404, any method but POST on the path 405, unknown methods included.
2. Key: `Authorization: Bearer <key>`, compared with `hmac.compare_digest` on bytes; otherwise 401. The body is not read before this.
3. `Content-Type` `application/json` (parameters allowed), else 415. So a browser page needs a preflight, which is never answered with CORS headers.
4. Length: a `Transfer-Encoding` header or no `Content-Length` 411; a value that is not digits only 400; above 8 MB 413.
5. Body, which as a whole must arrive within 10 s (the socket timeout, also 10 s, is only per read). `Expect: 100-continue` is answered only after steps 1 to 4. After a refusal that left the body unread the bridge reads and discards for up to 1 s, else a connection reset can lose the answer. The body: JSON of exactly the shape above, else 400. One system message with a string, one user message with a string or a non-empty list of `text` and `image_url` parts; exactly one token field, an integer (not `true` or `false`) from 1 to 32000; images only as `data:` URIs of `image/png`, `image/jpeg`, `image/gif` or `image/webp` with valid base64; no other field, so `stream: true` is 400; an http(s) address is 400 and nothing is fetched. `model` matches `[A-Za-z0-9][A-Za-z0-9._-]{0,99}`, so it cannot look like an option.
6. Slot: one of `--parallel` places (default 3, 1 to 10), waiting at most 15 s, else 503 with `Retry-After`.
7. Child: a fresh empty temp folder, the command below, one stdin line, stdin closed.
8. Temp folder removed and place freed, then the answer and one console line.

## Command and environment

```
claude -p --input-format stream-json --output-format stream-json --verbose --include-partial-messages
  --model <model> --effort low --system-prompt-file /dev/fd/<n>
  --tools "" --strict-mcp-config --safe-mode --setting-sources "" --disable-slash-commands
  --no-session-persistence --permission-mode dontAsk --no-chrome
```

- An argument list, never a shell. `claude` is found on `PATH`; the bridge does not start without it.
- `<n>` is the read end of a pipe passed with `pass_fds`; the parent closes its own copy of that end right after the spawn.
- stdin: `{"type":"user","message":{"role":"user","content":[...]}}`, `text` parts as they are, images as `{"type":"image","source":{"type":"base64","media_type":...,"data":...}}`, order kept; then one text part the bridge adds, always last: "Answer as the system message says." (see "Reading files through the text"). One line, then stdin is closed.
- The stdin line (up to about 8 MB) and the system message are written without blocking the deadline or the disconnect watch (a thread each, or non-blocking in the reading loop: the implementer's choice). A child that does not read cannot hold the handler; a broken pipe is not an error by itself.
- stdout is a pipe the bridge reads; stderr goes to `/dev/null`; the working folder is the temp folder; `start_new_session=True`, so the child leads its own process group.
- Environment, nothing else. From the parent, each only when set: `HOME`, `PATH`, `USER`, `TMPDIR`, `LANG`, `CLAUDE_CONFIG_DIR`, `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY` (also in lower case) and `NODE_EXTRA_CA_CERTS` (`--setting-sources ""` drops a proxy from the user's settings, so a developer behind one needs these; constitution §10). Set by the bridge: `CLAUDE_CODE_DISABLE_ATTACHMENTS=1`, `CLAUDE_CODE_MAX_RETRIES=0`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`, `DISABLE_AUTOUPDATER=1`, `CLAUDE_CODE_MAX_OUTPUT_TOKENS=<asked + 4000>`. So `ANTHROPIC_API_KEY` (it would silently replace the login) and the `CLAUDE_CODE_*` of a surrounding session never pass.
- Never `--bare` and never `CLAUDE_CODE_SIMPLE`: they do not read the subscription login.
- `claude` still adds its own short preamble and an environment block around our system message (tried), about 650 to 950 input tokens on a tiny call.

## Reading files through the text

`claude -p` itself expands `@path` (also `@"..."` and `@~/...`) in the last part, when that is a text, and puts the file into the model request: no tool, no event, so the `init` check cannot see it (tried against a fake API). A phrase or page could so send a private key or the `.env` with the bridge key to the model, and into an answer and the shared translation cache. Two independent barriers, each tried alone with a canary file:

1. `CLAUDE_CODE_DISABLE_ATTACHMENTS=1` in the child environment.
2. The fixed last text part after the backend's parts: only a last part that is text is scanned. It also stops a leading `/` from being run as a local command, which would answer 200 without asking a model (tried). A leading `!` is sent as text (tried).

The system message is not expanded (tried), so it needs no barrier.

Both depend on how Claude Code behaves, so `scripts/test-llm-bridge.py --installed-claude` checks the installed one (tasks.md 2.3).

## State of a call

- Stream: one JSON object per line. Events may come before `init` (the real `claude` sends `system/ui_invalidate` first). The `init` event must have `tools` and `mcp_servers` present and empty, else stop the child (502, isolation); a result without a preceding good `init` is the same failure. A `tool_use` stop is the same failure.
- A line or result that fails the call: before a good `init` the child is stopped at once. After one it gets 1 s to exit by itself, so that the exit code on the console is its own; its lines are still checked for isolation meanwhile, and no later line makes an answer.
- `--include-partial-messages`: the first `message_delta` with `stop_reason` `max_tokens` (it carries the usage) stops the child; the answer is the cut answer.
- `result`: test `is_error` (`subtype` stays `success` on errors). The answer is its text, the counts its `usage`. A success with no model message before it, or with a stop reason other than `end_turn` and `max_tokens` (and no other row of "Failures"), is 502 "unexpected end", not a full answer.
- Deadline: 55 s from the end of the request body; the slot wait is part of it. Past it, stop the child, 504.
- Disconnect: while waiting and while the child runs, the bridge watches the client socket; a closed client stops the child and frees the place, nothing is sent; the console line has status `-`. A client that only shuts its write side counts as closed; bytes after the body are read and discarded.
- Shutdown (INT, TERM, HUP): spawn, the registry of running children and reaping share one lock; once shutdown began nothing is spawned; every running child group is stopped; a caller still connected (running or waiting for a place) gets 503, also when its call ends after the shutdown began. The process exits after the handlers finished and removed their folders, waiting at most 5 s. The child is in its own group, so Ctrl-C reaches it only through this.
- Stopping, in every path, also after a normal result: signal the group before the leader is reaped, so the group id cannot belong to another process. SIGTERM to the group; read and discard stdout until it closes, at most 2 s; SIGKILL to the group; only then `wait()`. A group that is already gone is not an error: `ProcessLookupError`, and on macOS `PermissionError`, which `killpg` raises there when only an unreaped zombie is left (tried).

### Cut answer (O5)

A 200 with the partial text, as a real provider would send, was rejected after reading the backend: a cut JSON fails in `ExtractionAnswerParser` and the client then repeats the call (double plan use and wait), and a cut translation passes `TranslationService.fits` and is stored in the shared translation cache as a good answer. So: 200, empty `content`, `finish_reason: "length"`, real usage. `HttpLlmClient` treats blank content as a failed answer: 502 `LLM_PROVIDER_ERROR`, tokens counted, no repeat, nothing cached. `docs/deployment.md` (LLM, point 2) already describes this for reasoning models. The limit sent is the asked one plus 4000 for thinking, so an answer can be longer than asked by at most the unused headroom.

## Failures

The bridge reason is the text of the console line. "502" in the last column is `LLM_PROVIDER_ERROR`.

| Condition | Status | Console reason | Backend's caller sees |
|---|---|---|---|
| What `http.server` refuses itself: bad request line or version, request line or headers too long or too many | 400, 414, 431, 505 | bad request | 502 |
| Request line and headers not there in 10 s | no answer | no line | nothing |
| Path, method | 404, 405 | no such endpoint | 502 |
| Key missing or wrong | 401 | bad key | 502 |
| Content type, length | 415, 411, 400, 413 | the rule | 502 |
| Body wrong, short, or not all there in 10 s | 400 | the rule that failed, no values | 502 |
| No free place in 15 s | 503 | busy | 502 |
| Unknown model (`api_error_status` 404 or `model_not_found`) | 404 | unknown model | 502 |
| Plan limit: `api_error_status` 429, error `rate_limit`, or a `rate_limit_event` `rejected`, on a failed call | 429 | plan limit used up | 502 |
| No login (`no_credential`, `authentication_failed`) | 502 | Claude Code is not logged in | 502 |
| Refused by the model (stop reason `refusal`, unconfirmed) | 502 | refused | 502 |
| Tools or MCP servers in `init`, or a `tool_use` stop | 502 | isolation check failed | 502 |
| No readable result: crash, bad flag, broken JSON, no usage | 502 | unreadable, exit code; run `claude -p hi` by hand | 502 |
| Any other `is_error` | 502 | exit code, error code only if it matches `[a-z_]{1,40}` | 502 |
| Deadline of 55 s | 504 | timed out | 502 |
| Cut at the limit | 200, empty | cut at the output limit | 502, tokens counted |
| Success with no model message, or another stop reason | 502 | unexpected end | 502 |
| Shutdown, client still connected | 503 | bridge stopped | 502 |
| Client closed the connection | no answer, `-` | client closed the connection | nothing |
| Unexpected exception | 500 | the exception class | 502 |

One console line per call, also a successful one: time, model (`-` until the whole body passed its rules), status, seconds, token counts, reason. No traceback.

## Start and configuration

- Options: `--port` (default 11500), `--parallel` (default 3), `--env-file` (default: `.env` in the root of the checkout that holds the script). No option for the address: it binds 127.0.0.1. Listen backlog 64 (python's default 5 is below the backend's 20 translation calls).
- The key is the `LLM_API_KEY` line of that file (the last one; surrounding spaces stripped). Fewer than 32 characters or a character outside `[A-Za-z0-9._~+/=-]`, or no file or line: no start, the message names the rule, never the value. Quotes are outside the set.
- A port in use: a message that another bridge probably runs. Clones A, B and C share one bridge by having the same key.
- The times and limits are constants of the script. The tests load it as a module and shorten them; there is no option or variable for them.
- A root `.env` does apply to the `LLM_*` variables of the compose stack, although `compose.yaml` includes the infra files with `env_file: infra/dev.env` (tried). A variable set in the shell wins over the file for compose but not for the bridge.

## Security

| Threat | Answer |
|---|---|
| Access from the network | Binds 127.0.0.1 only, no option for another address (tried: the LAN address is refused). |
| Other local processes and containers | All arrive from 127.0.0.1 and cannot be told apart, so the key is the only gate: long key required, constant-time compare, checked before the body; body size, parallel and time limits. |
| Instructions in a page or phrase: run something | No tools, no MCP, no skills, plugins' commands, hooks, CLAUDE.md or session; empty folder; `init` and stop reason checked, fail closed; no local `/` command. |
| Instructions in a page or phrase: `@path` to a file | Two barriers, see "Reading files through the text"; checked against the installed `claude`. |
| Shell or option injection | Argument list; input only through stdin and the pipe; model name pattern. |
| Process list | No key, prompt, system message, image or answer in an argument; the key is not in the child's environment. |
| Disk | The bridge writes no file; the temp folder is empty and removed; `--no-session-persistence`. |
| Console | Only time, model, status, seconds, counts and fixed reasons; `claude`'s stderr and result text never. |
| The account's email address | Not removable with this login: a known limit, see below. |

## Known limits

- The number of connections is not capped. A local process or container can hold many, each for up to 10 s before the key check, and use up the bridge's file descriptors; only this machine and its containers can connect.
- The model sees the email address of the developer's own account (tried against a fake API). An instruction on a page can make it write it into an answer, which stays in the developer's own local database. Read a draft or screenshot before publishing it.
- A bridge killed with `kill -9` cannot stop its child; the child has its one message and ends by itself.
- The output of a really used-up plan limit is unconfirmed; it may show as the general 502 line.
- The plan's limits are shared with the developer's own work; an import batch or many translations can use them up.
- A later Claude Code version may change flags, the `init` event, the defaults of `-p` (`--bare` is announced as a future default) or how `@path` is read. A changed `init` fails closed and most other changes show as 502, but a broken `@path` barrier shows nothing: run the `--installed-claude` check again after an update.
- Managed settings and managed hooks still apply under `--safe-mode` (read in `claude --help`; none checked here).
- Native Linux Docker: a container's `host.docker.internal` is the bridge gateway there, which a 127.0.0.1 listener does not serve (inferred, not tried).
- Not tried yet: the backend's own HTTP client against a python server (it must send `Content-Length`). The live proof covers it.

## Rejected alternatives

- A token from `claude setup-token` in `CLAUDE_CODE_OAUTH_TOKEN` with an empty configuration folder, the one way left to keep the email address out: it makes a new long-lived credential to keep, and the owner decided for the login of this machine.
- `--bare`: does not read the login. An image as a temp file read by a tool: needs a tool on.
- `extra_hosts` or listening on another address: not needed, and the first changes a production compose file.
- Passing `max_tokens` exactly: small limits fail through thinking. Ignoring it: no limit.
- The system message as an argument: visible in the process list.
- Node: also dependency-free, but repository scripts that parse data use python3.

## Docs

`docs/deployment.md`, under "LLM", a subsection "Local stack with Claude":

- For whom: one developer, own Claude Code login, own local stack; never deployed, never shared, not for production; the deployed stack does not contain it.
- Needs: macOS or Linux, python3 3.9 or newer, a logged-in `claude`, Colima or Docker Desktop.
- Steps: a key with `openssl rand -hex 32`; the root `.env` lines `LLM_BASE_URL=http://host.docker.internal:11500/v1`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_MODEL_TRANSLATION`, `LLM_MODEL_IMPORT` (names that the live proof showed to fit the time limit); `scripts/llm-bridge`; recreate the backend; how to undo.
- Options, and one bridge for several clones with the same key; a proxy is taken from the shell that starts the bridge.
- After an update of Claude Code: run `python3 scripts/test-llm-bridge.py --installed-claude` again (no login or plan use).
- When something fails: the console line, `claude -p hi`, 502 in the app, a cut answer gives 502 (not 422 `EXTRACTION_INVALID`), plan limits are shared.
- The email address limit, and: do not publish a draft or screenshot made with the bridge without reading it. `setup-token` is not named.

`.env.example`: two or three comment lines at the `LLM_*` block: for a local stack `scripts/llm-bridge` can answer with the developer's own Claude Code login, the base URL above, a key of at least 32 characters, see `docs/deployment.md`. No value is set.
