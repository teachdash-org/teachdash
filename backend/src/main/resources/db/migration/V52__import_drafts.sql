-- Drafting of whole pages of an import into a lesson (#443): a draft and its pages.
create table import_drafts (
    id          uuid        primary key,
    teacher_id  uuid        not null references users (id) on delete cascade,
    import_id   uuid        not null references import_files (id) on delete cascade,
    course_id   uuid        not null, -- plain ids, kept after a delete
    lesson_id   uuid        not null,
    status      text        not null check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
    job_id      uuid        not null, -- the current job; no foreign key: finished jobs are deleted
    job_attempt integer,
    created_at  timestamptz not null
);
create index import_drafts_import_idx on import_drafts (import_id, created_at);
create unique index import_drafts_active_lesson_idx on import_drafts (lesson_id)
    where status in ('queued', 'running');

create table import_draft_pages (
    draft_id       uuid    not null references import_drafts (id) on delete cascade,
    import_id      uuid    not null, -- copy for the index; goes with its draft
    n              integer not null check (n >= 1),
    status         text    not null check (status in ('pending', 'running', 'done', 'failed')),
    claims         boolean not null, -- the page may not be drafted again
    part_id        uuid,
    saved          integer not null default 0,
    as_image       integer not null default 0,
    failed         integer not null default 0,
    image_item_ids uuid[]  not null default '{}',
    failure_code   text,
    primary key (draft_id, n),
    constraint import_draft_pages_failure_code_check check ((failure_code is not null) = (status = 'failed'))
);
create unique index import_draft_pages_claim_idx on import_draft_pages (import_id, n) where claims;
