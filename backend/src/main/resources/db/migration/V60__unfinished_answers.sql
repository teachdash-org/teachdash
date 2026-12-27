create table unfinished_answers (
    student_id   uuid        not null,
    item_id      uuid        not null references items (id) on delete cascade,
    course_id    uuid        not null,
    item_version bigint      not null,
    item_payload jsonb,
    answer       jsonb       not null,
    saved_at     timestamptz not null,
    primary key (student_id, item_id),
    foreign key (course_id, student_id)
        references course_assignments (course_id, student_id) on delete cascade
);
create index unfinished_answers_course_student_idx on unfinished_answers (course_id, student_id);
create index unfinished_answers_item_idx on unfinished_answers (item_id);
