create table notifications (
    id           uuid        primary key,
    recipient_id uuid        not null references users (id) on delete cascade,
    type         text        not null,
    params       jsonb       not null,
    teacher_id   uuid,
    student_id   uuid,
    created_at   timestamptz not null,
    read_at      timestamptz,
    foreign key (teacher_id, student_id)
        references teacher_students (teacher_id, student_id) match full on delete cascade
);

create index notifications_recipient_created_idx on notifications (recipient_id, created_at desc);
create index notifications_pair_idx on notifications (teacher_id, student_id);
