# Design: local-llm-bridge

UI design: none, no product code changes. No Flyway migration. No new dependency (python3 standard library; `claude` is the developer's installed tool).

## Context

See proposal.md, "Why". The caller is `HttpLlmClient`; it does not change. "Tried" below means run during the research (Claude Code 2.1.358, Colima, python3 3.9.6), partly against a local fake API.

## Goals / Non-Goals

Goals: one command, `scripts/llm-bridge`; the backend's LLM calls answer from Claude on a local stack; untrusted input cannot start a tool; nothing of a call is kept or printed.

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

Every error answer of the bridge has a fixed neutral JSON body (`{"error": {"message": "..."}}`) with no part of the request, the answer or `claude`'s output.

## Request path, in order

1. Method and path: another path is 404, another method on the path 405.
2. Key: `Authorization: Bearer <key>`, compared with `hmac.compare_digest` on bytes; otherwise 401. The body is not read before this.
3. `Content-Type` `application/json` (parameters allowed), else 415. So a browser page needs a preflight, which is never answered with CORS headers.
4. `Content-Length`: missing 411, above 8 MB 413.
5. Body, with a 10 s socket timeout: JSON of exactly the shape above, else 400. One system message with a string, one user message with a string or a non-empty list of `text` and `image_url` parts; exactly one token field, an integer from 1 to 32000; images only as `data:` URIs of `image/png`, `image/jpeg`, `image/gif` or `image/webp` with valid base64; no other field, so `stream: true` is 400; an http(s) address is 400 and nothing is fetched. `model` matches `[A-Za-z0-9][A-Za-z0-9._-]{0,99}`, so it cannot look like an option.
6. Slot: one of `--parallel` places (default 3, 1 to 10), waiting at most 15 s, else 503 with `Retry-After`.
7. Child: a fresh empty temp folder, the command below, one stdin line, stdin closed.
8. Answer, one console line, temp folder removed, place freed.

A request answered before its body was read closes the connection.

## Command and environment

```
claude -p --input-format stream-json --output-format stream-json --verbose --include-partial-messages
  --model <model> --effort low --system-prompt-file /dev/fd/<n>
  --tools "" --strict-mcp-config --safe-mode --setting-sources "" --disable-slash-commands
  --no-session-persistence --permission-mode dontAsk --no-chrome
```

- An argument list, never a shell. `claude` is found on `PATH`; the bridge does not start without it.
- `<n>` is the read end of a pipe passed with `pass_fds`; the bridge writes the system message from a thread, so a long one cannot block.
- stdin: `{"type":"user","message":{"role":"user","content":[...]}}`, `text` parts as they are, images as `{"type":"image","source":{"type":"base64","media_type":...,"data":...}}`, order kept.
- stdout is a pipe the bridge reads; stderr goes to `/dev/null`; the working folder is the temp folder; `start_new_session=True`, so the child leads its own process group.
- Environment, nothing else: `HOME`, `PATH`, `USER`, `TMPDIR`, `LANG`, `CLAUDE_CONFIG_DIR` (each only when set), `CLAUDE_CODE_MAX_RETRIES=0`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`, `DISABLE_AUTOUPDATER=1`, `CLAUDE_CODE_MAX_OUTPUT_TOKENS=<asked + 4000>`. So `ANTHROPIC_API_KEY` (it would silently replace the login) and the `CLAUDE_CODE_*` of a surrounding session never pass.
- Never `--bare` and never `CLAUDE_CODE_SIMPLE`: they do not read the subscription login.
- `claude` still adds its own short preamble and an environment block around our system message (tried), about 650 to 950 input tokens on a tiny call.

## State of a call

- Stream: one JSON object per line. The `init` event must have `tools` and `mcp_servers` present and empty, else stop the child (502, isolation); a result without a preceding good `init` is the same failure. A `tool_use` stop is the same failure.
- `--include-partial-messages`: the first `message_delta` with `stop_reason` `max_tokens` (it carries the usage) stops the child; the answer is the cut answer.
- `result`: test `is_error` (`subtype` stays `success` on errors). The answer is its text, the counts its `usage`.
- Deadline: 55 s from the end of the request body; the slot wait is part of it. Past it, stop the child, 504.
- Disconnect: while waiting and while the child runs, the bridge watches the client socket; a closed client stops the child and frees the place, nothing is sent.
- Shutdown (INT, TERM, HUP): no new calls, every running child group is stopped, then exit. The child is in its own group, so Ctrl-C reaches it only through this.
- Stopping, in every path, also after a normal result: signal the group before the leader is reaped, so the group id cannot belong to another process. SIGTERM to the group; wait until the child's stdout closes, at most 2 s; SIGKILL to the group; only then `wait()`. A group that is already gone is not an error.

### Cut answer (O5)

A 200 with the partial text, as a real provider would send, was rejected after reading the backend: a cut JSON fails in `ExtractionAnswerParser` and the client then repeats the call (double plan use and wait), and a cut translation passes `TranslationService.fits` and is stored in the shared translation cache as a good answer. So: 200, empty `content`, `finish_reason: "length"`, real usage. `HttpLlmClient` treats blank content as a failed answer: 502 `LLM_PROVIDER_ERROR`, tokens counted, no repeat, nothing cached. `docs/deployment.md` (LLM, point 2) already describes this for reasoning models. The limit sent is the asked one plus 4000 for thinking, so an answer can be longer than asked by at most the unused headroom.

## Failures

The bridge reason is the text of the console line. "502" in the last column is `LLM_PROVIDER_ERROR`.

| Condition | Status | Console reason | Backend's caller sees |
|---|---|---|---|
| Path, method | 404, 405 | no such endpoint | 502 |
| Key missing or wrong | 401 | bad key | 502 |
| Content type, length | 415, 411, 413 | the rule | 502 |
| Body wrong, short, or not read in 10 s | 400 | the rule that failed, no values | 502 |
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

One console line per call, also a successful one: time, model (`-` before it is checked), status, seconds, token counts, reason. No traceback with content: unexpected exceptions print the exception class only.

## Start and configuration

- Options: `--port` (default 11500), `--parallel` (default 3), `--env-file` (default: `.env` in the root of the checkout that holds the script). No option for the address: it binds 127.0.0.1.
- The key is the `LLM_API_KEY` line of that file (the last one; surrounding spaces stripped). Fewer than 32 characters or a character outside `[A-Za-z0-9._~+/=-]`, or no file or line: no start, the message names the rule, never the value. Quotes are outside the set.
- A port in use: a message that another bridge probably runs. Clones A, B and C share one bridge by having the same key.
- The times and limits are constants of the script. The tests load it as a module and shorten them; there is no option or variable for them.
- A root `.env` does apply to the `LLM_*` variables of the compose stack, although `compose.yaml` includes the infra files with `env_file: infra/dev.env` (tried). A variable set in the shell wins over the file for compose but not for the bridge.

## Security

| Threat | Answer |
|---|---|
| Access from the network | Binds 127.0.0.1 only, no option for another address (tried: the LAN address is refused). |
| Other local processes and containers | All arrive from 127.0.0.1 and cannot be told apart, so the key is the only gate: long key required, constant-time compare, checked before the body; body size, parallel and time limits. |
| Instructions in a page or phrase | No tools, no MCP, no skills, plugins' commands, hooks, CLAUDE.md or session; empty folder; `init` and stop reason checked, fail closed. |
| Shell or option injection | Argument list; input only through stdin and the pipe; model name pattern. |
| Process list | No key, prompt, system message, image or answer in an argument; the key is not in the child's environment. |
| Disk | The bridge writes no file; the temp folder is empty and removed; `--no-session-persistence`. |
| Console | Only time, model, status, seconds, counts and fixed reasons; `claude`'s stderr and result text never. |
| The account's email address | Not removable with this login: a known limit, see below. |

## Known limits

- The model sees the email address of the developer's own account (tried against a fake API). An instruction on a page can make it write it into an answer, which stays in the developer's own local database. Read a draft or screenshot before publishing it.
- A bridge killed with `kill -9` cannot stop its child; the child has its one message and ends by itself.
- The output of a really used-up plan limit is unconfirmed; it may show as the general 502 line.
- The plan's limits are shared with the developer's own work; an import batch or many translations can use them up.
- A later Claude Code version may change flags, the `init` event or the defaults of `-p` (`--bare` is announced as a future default). A changed `init` fails closed; other changes show as 502.
- Managed settings and managed hooks still apply under `--safe-mode` (read in `claude --help`; none checked here).
- Native Linux Docker: a container's `host.docker.internal` is the bridge gateway there, which a 127.0.0.1 listener does not serve (inferred, not tried).
- The separate flags were tried, not this exact command as a whole, and not the backend's own HTTP client against a python server (it must send `Content-Length`). The live proof covers both.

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
- Options, and one bridge for several clones with the same key.
- When something fails: the console line, `claude -p hi`, 502 in the app, a cut answer gives 502 (not 422 `EXTRACTION_INVALID`), plan limits are shared.
- The email address limit, and: do not publish a draft or screenshot made with the bridge without reading it. `setup-token` is not named.

`.env.example`: two or three comment lines at the `LLM_*` block: for a local stack `scripts/llm-bridge` can answer with the developer's own Claude Code login, the base URL above, a key of at least 32 characters, see `docs/deployment.md`. No value is set.
