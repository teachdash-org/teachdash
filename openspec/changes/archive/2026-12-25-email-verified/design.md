# Design

## Context

See `proposal.md`. Today `JoinLinkService.joinAsVisitor` hashes the password outside the transaction, locks the teacher, creates the user and the assignment, and the controller starts the session. A link sets a password only through `PasswordLinkService.use`. `MailService.enqueue` requires the caller's transaction. No new dependency.

## Goals / Non-Goals

**Goals:** no account before the address is proven; reuse the join, mail, token and rate-limit code.

**Non-Goals:** see "Out of scope" in `proposal.md`.

## Decisions

### Migration `V50__email_verification.sql`

```sql
alter table users add column email_verified_at timestamptz;
update users set email_verified_at = created_at;

create table pending_registrations (
    token_hash      varchar(64)  primary key,
    email           varchar(320) not null,
    name            varchar(200) not null,
    time_zone       varchar(64)  not null,
    native_language varchar(2)   not null references languages (code),
    password_hash   varchar(200) not null,
    teacher_id      uuid         not null references users (id) on delete cascade,
    expires_at      timestamptz  not null
);
create unique index pending_registrations_email_lower_uq on pending_registrations (lower(email));
```

The email is stored stripped, as typed; `mailedTo` is that value. V49 is the last migration on main; if another one takes V50 first, renumber in a new commit (#98 catches duplicates).

### Ownership

`enrolment` holds the repository, the service, the purge job and the controller of `/api/email-verifications`, and calls `accounts` (create the user, mark it verified, check the address). `accounts` owns the column: one repository update sets `email_verified_at` when it is null, used by `PasswordLinkService.use`, `AdminBootstrap` and verification; `updateEmail` sets it to null in the same statement. `AdminBootstrap.run` is one transaction, so the first admin and its mark commit together. The column is not mapped into any API answer.

### Join transaction

Bcrypt first, outside any transaction. Then, in one transaction:

1. `lockTeacher(joinToken)` (410).
2. An account with the email: 409 `EMAIL_TAKEN` with the `email` field error, as today (api-errors R2-S3).
3. `smtp` mode only: `requireDeliverable` (422).
4. Upsert: `insert ... on conflict ((lower(email))) do update` sets every column, so the old token dies.
5. `smtp` mode: enqueue `verify-email` with `MailOrigin.ADMIN` and `MailLocale.of(nativeLanguage)`. A 429 with `Retry-After` rolls the upsert back.

`verify-email.en.txt` and `.ru.txt` hold fixed text and `{link}` only, like the set-password templates: opening the link creates the account; ignore the mail if you did not ask for it. No submitted value (name, teacher) goes into the subject or body, because an anonymous caller chooses the recipient.

`response` mode enqueues nothing, so no throttle or 422 applies, and the service returns the link for `verifyLink`. It uses the same mode check as the other links, so the accounts R17 guard (http on loopback only) covers it with no new code.

### Verification transaction

1. Read the row by token hash, no lock (none: 410).
2. Lock the teacher row, active only (410). The join link is not checked again.
3. `delete ... where token_hash = ? and expires_at > ? returning *` (no row: 410).
4. Create the student with the stored hash (409 from the unique email index), mark it verified, assign the teacher.

So a dead token or inactive teacher (410) is answered before a taken email (409). A 409 or a failure rolls the delete back, so the row stays. The controller starts the session after the commit with `SessionStarter`, which replaces any existing session and the CSRF token. The request is `{token}`, not blank and at most 64 characters.

When #460 adds the seat check, it goes in this transaction after the teacher lock and before the account is created.

### Lock order, and why there is no deadlock

Teacher, then pending row, then `users`. Both transactions take a teacher lock first and then only one pending row. A join through teacher B that replaces a row of teacher A waits, at most, for that row; its holder (a verification under teacher A's lock) never asks for teacher B's lock, so no cycle forms. A verification that was waiting on a replaced row finds no row for its token and answers 410. The purge locks pending rows only.

Accepted race: a join through teacher B can check "no account" and then wait in its upsert for a row that a verification under teacher A is deleting. After that commit it inserts a new row and answers 202, although the email now has an account; its token gets 409. There is no re-check. The same holds for a teacher's add of the student that runs in parallel with a join.

### Limiter and security

`POST /api/email-verifications` is added to `permitAll` in `SecurityConfig` (CSRF still applies) and gets its own `Limiter` in `RateLimitFilter`, built as for join: `teachdash.rate-limit.email-verification.max=30`, `.window=10m`, lifted in `application-test.properties`. The package-private constructor used by `RateLimitFilterIpKeyTest` keeps its parameters and passes the defaults.

### Secrets handling

The table holds the SHA-256 hash of the token (`TokenHash`, token from `TokenGenerator`) and the bcrypt hash of the password, never either value. Records that carry a token, link, password or hash have a redacting `toString`. As for the other mailed links, the `mail.send` payload holds the link until the job is done or failed, then it is erased.

### Purge

One `delete from pending_registrations where expires_at <= ?` with the application clock, run by a scheduled component like `MediaCleanupJob`: `teachdash.pending-registration.cleanup.enabled` (default true, false in tests) and `.cron` (default `0 30 3 * * *`, UTC). Tests of the deletion call the service; R21-S13 starts the application again and reads the scheduled tasks, as media-cleanup R1-S10 does.

### Testing the backfill

R20-S1 runs Flyway on a separate empty database of the test container up to version 49, inserts the accounts, then migrates to the latest version.

## Risks / Trade-offs

- [Between the deploy and the mail set-up a join answers 202 but no mail arrives when `MAIL_HOST` is blank] → the job fails with `MAIL_NOT_CONFIGURED`; the person joins again once mail works. Stated in `docs/deployment.md`.
- [The 409 at the join shows that an address has an account] → unchanged from today; #1045 limits the teacher add paths and is only a neighbour.
- [The requester, not the mailbox owner, chooses the password] → accepted (proposal, D20). Anyone with a join link (a teacher has one) can register somebody else's address with their own password; if the owner opens the mailed link, the account exists, is marked verified, sits under that teacher, and the requester can log in to it. This is not weaker than today, where the same person gets the account with no mail at all. One new effect: the mailed link signs the owner in to an account whose password the requester knows, so the owner may put work into it. Limits: the fixed mail text says to ignore an unrequested mail, 5 mails per address per hour, the per-IP limits, and the owner's own password reset (accounts R18), which replaces the password.
- [Anyone can replace a pending registration of another address] → the mail goes to the owner of the address only and the newest wins. The mail throttle does not protect the owner: after 5 joins by someone else within an hour, the owner's own join gets 429, and the mails in the owner's box carry only the other person's registrations (only the newest link works).

## Migration Plan

Flyway runs V50 at start; it adds a column and a table and fills the new column. #524 is already on main, so the page handles the 202. Visitors who already have an account are unaffected. Rolling back the code leaves the column and table unused; accounts created by the old code meanwhile have an empty mark until their next link use.
