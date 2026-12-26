# Design

## Context

`VocabularyPracticeService.answer` is one transaction: it locks the student's entry (`select ... for update`), checks CHOOSE, compares and upserts `vocabulary_practice`. The row lock already serialises the answers to one entry, also the first one, when no practice row exists. See proposal.md "Why".

## Goals / Non-Goals

**Goals:** count a marked answer once, also when two copies arrive together.

**Non-Goals:** see proposal.md "Out of Scope".

## Decisions

### The request

`PracticeAnswerRequest` gets `String requestId` with `@Pattern` of 8-4-4-4-12 hex digits and no `@NotNull` (D10). Bean validation passes null. A number or boolean already fails as `INVALID_TYPE` for a `String` field (`StrictStringJsonConfig`), an array or object too. The controller turns a present value into a `UUID`, which also makes letter case irrelevant. Not a `UUID` field: "" would become null, and `UUID.fromString` accepts short forms such as "1-1-1-1-1".

### Order in the transaction

1. Lock the entry; none: 404.
2. With a key: read the kept result of `(entry, key)`. Found with the same fingerprint: return it, write nothing. Found with another: 409 `REQUEST_ID_REUSED`.
3. CHOOSE check, comparison, state upsert, as today.
4. With a key: insert the result, then delete all but the 10 with the highest `seq` of this entry.

Step 2 is a statement of its own after the lock, so under READ COMMITTED it sees what the call that held the lock committed. Before the lock, two equal calls would both miss and the second would count and then break the primary key (500). After the CHOOSE check, a retry could get 409 for an answer already counted. A rejected call throws inside the transaction and keeps nothing (D13). No new lock.

### Fingerprint

SHA-256 over the mode, a newline and the answer as sent, UTF-8 (D11). The mode is `CHOOSE` or `TYPE`, so the newline is an unambiguous separator. The normalised answer is not used: the client repeats the same bytes.

### Code

No new class layer (D19): the lookup, insert and pruning are methods of `VocabularyPracticeRepository`; the service keeps the order above. A record of a kept result has a redacted `toString` (it holds `expected`); neither answer nor `expected` is logged.

## Migrations

`V58__vocabulary_practice_results.sql`, one `create table`, no backfill, no existing row touched (D7, D17, D20):

```sql
create table vocabulary_practice_results (
    entry_id    uuid     not null references vocabulary_entries (id) on delete cascade,
    request_id  uuid     not null,
    fingerprint bytea    not null,
    correct     boolean  not null,
    expected    text     not null,
    streak      smallint not null,
    learned     boolean  not null,
    seq         bigint   generated always as identity,
    primary key (entry_id, request_id)
);
```

The primary key serves the lookup and, by its first column, the pruning and the cascade. The number is compared with `origin/main` and the open PRs again right before the merge.

## Risks / Trade-offs

- [After 10 newer marked answers to the same entry a key is forgotten, and that repeat is counted] -> accepted (D12); a retry follows its first call closely.
- [The practice page sends no key, so the student still sees the bug] -> the follow-up of proposal.md.
- [The hash of a short word can be guessed] -> it exists to compare, not to hide (D11).
- [A repeat after an edit shows the old `expected`] -> accepted (D14): it is the result of the answer that was given.

## Migration Plan

A normal deploy. A rollback leaves the table unused; an older backend ignores `requestId`.
