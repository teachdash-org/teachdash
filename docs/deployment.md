# Deployment

Details moved from `openspec/constitution.md` §4 and §6. The rules that stay there:
no plaintext secrets, config from environment variables, Flyway on start, local and
prod environments only.

## Production secrets

- Production: SOPS + age encrypted file in `infra/`, decrypted by CI at deploy time
  into `.env` on the server (mode 600). The age key lives only with the owner and
  in GitHub Actions secrets.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `ADMIN_NAME` are needed only for the first start, when no admin exists; a fresh deploy without them starts with a WARN and no admin, and later starts ignore them.

## Server and pipeline

- One VPS, Docker Compose, Caddy (automatic HTTPS).
- GitHub Actions on push to `main`: tests → build images → push to GHCR → SSH to
  server → `docker compose pull && docker compose up -d`.
- Production never loads the root `compose.yaml` or `infra/docker-compose.dev.yml`:
  the dev file lifts the login rate limits for e2e.
- Live lesson streams are server-sent events. Production Caddy uses the same route for
  them as `infra/Caddyfile` (#9 applies it). A proxy in front of it must not buffer or
  compress `text/event-stream`, must allow idle connections of at least 60 s (a `ping` event
  every 20 s, `teachdash.live.heartbeat`) and streams of up to 4 h 20 s
  (`teachdash.live.max-duration` plus one heartbeat).

## Backups

- Nightly `pg_dump` to off-server storage; restore is tested before real users join.

## Media

A teacher's library quota is not a variable: the teacher's plan tier decides it (`free` 1 GB, `standard` 5 GB, `pro` 20 GB). Existing and new teachers are on `pro`, so size the media volume for it, and the admin changes a tier with `PUT /api/admin/teachers/{id}/plan`. No file is deleted because of the quota. `teachdash.media.quota-bytes` (`TEACHDASH_MEDIA_QUOTA_BYTES`) no longer does anything. The student and teacher answer file quotas stay settings.

## PDF import

A teacher may upload a PDF. The job `import.render` turns it into page images in a second Java process, so a hostile or huge file cannot stop the backend.

Memory: the backend image starts with `-XX:MaxRAMPercentage=40`, so its heap is at most 40% of the memory the container sees (the host RAM, as the compose file sets no limit). Beside it runs at most one render process, whose heap is at most 768 MB and which takes up to about 1 GB in all. Postgres, Caddy and the log agent need the rest; the defaults are meant for a server with 4 GB.

Settings, all optional. None is passed through by `infra/docker-compose.yml`: add a changed one to the `environment` of the `backend` service, written as Spring reads it (upper case, `.` as `_`, `-` dropped, so `teachdash.import.render.max-heap` is `TEACHDASH_IMPORT_RENDER_MAXHEAP`). A value out of range stops the backend at start with the property's name.

| Property | Default | Meaning |
| --- | --- | --- |
| `teachdash.import.pdf-max-bytes` | 31457280 (30 MB) | Largest PDF accepted. At least 1. |
| `teachdash.import.max-pdf-pages` | 40 | Most pages of a PDF. At least 1. |
| `teachdash.import.render-dpi` | 150 | Resolution of a page image. At least 1. |
| `teachdash.import.max-render-side` | 2500 | Longest side of a page image in pixels. At least 32. |
| `teachdash.import.max-pixels` | 40000000 | Most pixels of a page image and of an uploaded image. |
| `teachdash.import.render.max-heap` | 768MB | Heap of the render process. Positive. |
| `teachdash.import.render.page-timeout` | 2m | Time for one page, the first one with the opening of the file. Positive and shorter than the lease of the job (`teachdash.jobs.lease.[import.render]`, 5m). |
| `teachdash.import.render.run-timeout` | 30m | Time for the whole file. Positive; keep it below `teachdash.import.cleanup.grace`. |
| `teachdash.import.render.work-dir` | `teachdash-render` in the temp directory | Where a run keeps the PDF copy and the page being drawn. Each run has a directory of its own and removes it. |
| `teachdash.import.render.repair.enabled` | true | A task, every minute, fails the imports whose job ended without ending them. |
| `teachdash.jobs.concurrency.[import.render]` | 1 | Renders at a time, counted in the database for all instances. |

A PDF above 31522816 bytes also needs a higher `spring.servlet.multipart.max-file-size` and `max-request-size`, and above 32 MB (decimal) a higher `max_size` of the import upload in `infra/Caddyfile`.

On a small server, lower `teachdash.import.render.max-heap` first, then `teachdash.import.render-dpi` or `teachdash.import.max-pdf-pages`. A page that no longer fits the heap fails its import with `PDF_UNREADABLE`; a large JPEG 2000 scan is the first to do so. Keep the render concurrency at 1.

The daily import cleanup also removes run directories that a killed backend left, once older than the cleanup grace (1 day). With several instances only the one that runs the cleanup clears its own work directory.

## Mail

The backend sends mail as `mail.send` jobs through SMTP. The variables are optional and read from the environment:

| Variable | Meaning |
| --- | --- |
| `MAIL_HOST` | SMTP host. Empty means mail is not configured. |
| `MAIL_PORT` | SMTP port. Default 587 when unset or empty. |
| `MAIL_USERNAME` | SMTP user. When set, SMTP authentication is on. |
| `MAIL_PASSWORD` | SMTP password. |
| `MAIL_FROM` | Sender address. Empty means mail is not configured. |

When `MAIL_HOST` or `MAIL_FROM` is blank, the backend starts and logs a warning, and every mail job fails at once with the code `MAIL_NOT_CONFIGURED` in `jobs.last_error` and no retry. Production sends through Resend over SMTP; #520 sets that up. Which features send mail, and when, is decided by `TEACHDASH_MAIL_DELIVERY` (#417). A visitor's join through a join link creates no account: it stores a pending registration and mails a verification link, and opening the link creates the account. With mail not configured the join still answers 202 but no mail goes out (the job fails with `MAIL_NOT_CONFIGURED`), so the person joins again once mail works. In `response` mode the set-password, reset and email verification links come back in the API response instead of by mail (the public password-reset request returns none). The `response` mode starts only when the `APP_BASE_URL` host is `localhost`, `127.0.0.1` or `[::1]` with the `http` scheme.

> **Warning:** the guard checks only the configured value, not the network. Never make a `response`-mode instance reachable from other machines. The dev stack publishes its ports on 127.0.0.1 only; do not change that mapping, put a reverse proxy in front of it or tunnel to it while in `response` mode. Otherwise every admin or teacher can read set-password and reset links (for example from `POST /api/teacher/students/{id}/reset-link`) and take over accounts, and anyone with a join link can get the verification link for an address they do not own. Production uses the default `smtp`.

### Local flow

Dev runs in `response` mode (#417), so no mail is queued by default. To see mail in Mailpit (SMTP 1025, web UI http://localhost:8025, by default), export these in the shell that runs `docker compose up`:

```
export TEACHDASH_MAIL_DELIVERY=smtp MAIL_HOST=mailpit MAIL_PORT=1025 MAIL_FROM=dev@localhost
```

A root `.env` does not work for this: `compose.yaml` interpolates the included files from `infra/dev.env` and the shell only, and the dev value of `TEACHDASH_MAIL_DELIVERY` is `${TEACHDASH_MAIL_DELIVERY:-response}`, so a shell value wins.

## LLM

The backend calls a language model through one HTTP adapter that speaks OpenAI-compatible chat completions (`POST {LLM_BASE_URL}/chat/completions`, Bearer key, images as `data:` URIs). No provider is chosen yet. Going to production later needs only these variables in the server environment; the variables are optional:

| Variable | Meaning |
| --- | --- |
| `LLM_BASE_URL` | Provider base URL without `/chat/completions`. Empty means not configured. |
| `LLM_MODEL` | Default model name, used by every feature without its own model. Empty leaves those features not configured. |
| `LLM_MODEL_TRANSLATION` | Model for translation. Unset, empty or blank means `LLM_MODEL`. |
| `LLM_MODEL_IMPORT` | Model for import extraction. Unset, empty or blank means `LLM_MODEL`. |
| `LLM_API_KEY` | Provider key, sent as a Bearer token. A production secret (SOPS file, see Production secrets); never logged. Empty means not configured. |
| `LLM_MAX_TOKENS_FIELD` | `max_tokens` (default when unset, empty or blank) or `max_completion_tokens`, one value for every model. Any other value stops the backend at start. |

A feature (translation, import) is configured when `LLM_BASE_URL`, `LLM_API_KEY` and its resolved model (its own variable, else `LLM_MODEL`) are not blank. Otherwise the backend starts and logs one warning naming the features that are not configured, the rest of the application is unaffected, and their LLM calls answer 503 `LLM_UNAVAILABLE` at once without a request to any provider. A new translation model misses the translation cache: cached translations of the old model are not served and expire by themselves, so provider calls rise for a while. The LLM is not part of `/actuator/health`. Timeouts are 5 s to connect and 60 s to read (`teachdash.llm.connect-timeout` and `teachdash.llm.read-timeout`); the 60 s read timeout covers each whole request, from sending it to the last byte of the answer. A rejected answer is asked again once, so a call can take twice as long.

Data location: provider not chosen yet; record its data location when chosen.

Candidate providers that accept OpenAI-style chat completions with `image_url` data URIs (none chosen): Mistral, Scaleway (EU), Gemini (`/v1beta/openai`), Azure OpenAI in an EU region, OpenAI, OpenRouter. Anthropic's compatibility endpoint is for testing only. Gotchas:

1. Newer OpenAI and reasoning models reject `max_tokens` and want `max_completion_tokens`: set `LLM_MAX_TOKENS_FIELD`.
2. Reasoning tokens count as output and can exhaust a small limit, giving an empty answer; that is a 502 `LLM_PROVIDER_ERROR`, and its tokens are still counted.
3. Azure OpenAI uses the deployment name as the value of `LLM_MODEL`, `LLM_MODEL_TRANSLATION` and `LLM_MODEL_IMPORT`, and whether a static key works as a Bearer token is unverified.

### Local stack with Claude

For one developer, on their own local stack, under their own Claude Code login: `scripts/llm-bridge` answers the backend's LLM calls by running `claude -p` once per call, with no tools. It is not for production: it is not part of the deployed stack, and it is never deployed or shared with other people.

Needs: macOS or Linux, python3 3.9 or newer, `claude` on `PATH` and logged in (check with `claude -p hi`), Colima or Docker Desktop.

1. Make a key: `openssl rand -hex 32`.
2. In the root `.env` set these lines. The key has at least 32 characters of `A-Z a-z 0-9 . _ ~ + / = -`, without quotes. A variable set in the shell wins over the file for compose but not for the bridge.

   ```
   LLM_BASE_URL=http://host.docker.internal:11500/v1
   LLM_API_KEY=<the key>
   LLM_MODEL=sonnet
   LLM_MODEL_TRANSLATION=sonnet
   LLM_MODEL_IMPORT=sonnet
   ```

3. Start `scripts/llm-bridge` and leave it running. It listens on 127.0.0.1 only and prints one line per call; no prompt, image or answer.
4. Recreate the backend: `docker compose up -d backend`.

To undo: stop the bridge (Ctrl-C), remove these lines from `.env` and recreate the backend.

Options: `--port` (default 11500; change `LLM_BASE_URL` with it), `--parallel` (calls at a time, default 3, 1 to 10), `--env-file` (default: the `.env` in the root of the checkout that holds the script). Several clones can share one bridge when their `.env` files have the same key. Behind a proxy, start the bridge from a shell that has the proxy variables: the proxy in the Claude Code settings is not used.

After an update of Claude Code run `python3 scripts/test-llm-bridge.py --installed-claude` again. It checks that the installed `claude` offers no tools and reads no file named in a text, against a fake API on 127.0.0.1: no login and no plan use. A change there can otherwise go unnoticed. On a machine with managed settings of Claude Code the check refuses to run.

When something fails:

- Read the console line of the bridge: it gives the status and the reason. Then run `claude -p hi` by hand.
- In the app every error answer of the bridge is 502 `LLM_PROVIDER_ERROR`. If there is no console line, the call did not reach the bridge: check that it runs and that `LLM_BASE_URL` has its port.
- An answer cut at the output limit is empty, so it is also 502, not 422 `EXTRACTION_INVALID`; its tokens are counted.
- The limits of your Claude plan are shared with your own work; an import or many translations can use them up.

Claude Code puts the email address of your account into what the model sees, and this cannot be switched off with this login. An instruction on an imported page can make the model write it into an answer. Do not publish a draft or a screenshot made with the bridge without reading it first.

### Daily limits and usage records

Features call the model only through the metered client, which limits the tokens (input plus output) of one UTC day. The variables are optional:

| Variable | Meaning |
| --- | --- |
| `LLM_DAILY_TOKENS_STUDENT` | Tokens a student may use per day. Unset or empty means 100000. |
| `LLM_GLOBAL_DAILY_TOKENS` | Cap for all users together per day. Unset or empty means 10000000. |

A teacher's daily token limit is not a variable: the teacher's plan tier decides it (`free` 200000, `standard` 500000, `pro` 2000000). Existing and new teachers are on `pro`, and the admin changes a tier with `PUT /api/admin/teachers/{id}/plan`. No tier blocks a teacher completely; deactivate the teacher for that. `LLM_DAILY_TOKENS_TEACHER` no longer does anything.

A value of 0 refuses every call under that limit; a negative value stops the backend at start. A user at or over their limit gets 429 `LLM_LIMIT_REACHED` with `Retry-After` (seconds to UTC midnight). When all users together are at or over the cap, a call gets 503 `LLM_BUDGET_EXHAUSTED`. The admin has no user limit, but their tokens count towards the cap and the cap applies to them. Calls already running are not stopped, so a day can end slightly above a limit.

Each call that got a provider answer is stored as a row in `llm_usage` (user, feature, model, token counts, time; no prompt or answer). A job deletes rows older than 90 days at 04:00 UTC (`teachdash.llm.usage-cleanup.enabled` and `.cron`).

Translation of selected words has its own limit: 200 successful provider calls per user and UTC day (`teachdash.translation.daily-limit`); over it a request gets 429 `TRANSLATION_LIMIT_REACHED` with `Retry-After`. Translations are cached for 30 days (`teachdash.translation.cache-ttl`), and a job deletes expired ones at 04:30 UTC (`teachdash.translation.cleanup.enabled` and `.cron`). At most 20 translation calls to the provider run at once in the application (`teachdash.translation.max-concurrent-calls`); a request over that gets 503 `LLM_UNAVAILABLE`.

Extraction of a draft item from a region of an imported page calls the model with the image. A teacher has at most 2 extractions running at once; a third gets 429 `RATE_LIMITED` with `Retry-After: 30`. At most 10 run at once in the application (`teachdash.import.extract-max-concurrent`); a request over that gets 503 `LLM_UNAVAILABLE` without `Retry-After`. Both counts are per backend instance and a restart clears them. An answer of the model is limited to 4000 tokens (`teachdash.import.extract-max-output-tokens`); a cut answer gets 422 `EXTRACTION_INVALID`. Both settings must be at least 1. Every content language needs an English name for the prompt, `teachdash.import.languages.<code>.name`: the backend does not start without it, so set it when you add a content language.

The analysis of a whole page finds its exercises with one call (the layout call) and then extracts each block with a call of its own. Its settings are optional, a value out of range stops the backend at start with the property's name, and `infra/docker-compose.yml` passes none of them through (add a changed one as described under PDF import, so `teachdash.import.max-blocks` is `TEACHDASH_IMPORT_MAXBLOCKS`).

| Property | Default | Meaning |
| --- | --- | --- |
| `teachdash.import.max-blocks` | 30 | Most blocks taken from the layout answer, the rest is ignored. 1 to 50. Pictures do not count in it and have their own limits (20 a page, and 50 less the number of blocks); a page over one of them gets one image of the whole page instead of its pictures. |
| `teachdash.import.max-calls-per-page` | 31 | Most calls for one page, the layout call included; blocks left over fail with `CALL_LIMIT`. 1 to 51. |
| `teachdash.import.layout-max-output-tokens` | 4000 | Longest layout answer in tokens. 500 to 16000. |

A page costs at most the smaller of `max-calls-per-page` and 1 + `max-blocks` calls: 31 by default. A rejected answer is asked again, so that is up to 62 HTTP requests. With the 60 s read timeout an analysis waits at most 62 minutes for the provider by default (102 minutes at the highest settings), plus the time to read the page image for each call. A page of 30 blocks is estimated at about 100,000 tokens, half of a `free` teacher's daily limit; this is not measured, depends on the model, and an answer asked again adds its tokens. At a token limit the analysis stops and keeps the blocks already done. An analysis does not count among a teacher's 2 running extractions, nor among the 10 of the application, so `teachdash.import.extract-max-concurrent` does not cap analysis calls.

A teacher may draft whole pages of an import into a lesson. Each page is one `import.draft` job, which analyses the page as above and saves it. `teachdash.jobs.concurrency.[import.draft]` (2) is how many pages are drafted at a time, counted in the database for all instances, and `teachdash.jobs.concurrency-per-key.[import.draft]` (1) how many of one teacher. Both are optional, at least 1, and not passed through by `infra/docker-compose.yml`. An analysis takes no place among the extractions, so these two settings are what limits the load of drafting.
