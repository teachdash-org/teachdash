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
