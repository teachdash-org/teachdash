create table group_courses (
    group_id    uuid        not null,
    course_id   uuid        not null,
    teacher_id  uuid        not null,
    assigned_at timestamptz not null,
    primary key (group_id, course_id),
    foreign key (group_id, teacher_id)
        references student_groups (id, teacher_id) on delete cascade,
    foreign key (course_id, teacher_id)
        references courses (id, teacher_id) on delete cascade
);
create index group_courses_course_idx on group_courses (course_id);

create table group_lesson_access (
    group_id  uuid not null,
    course_id uuid not null,
    lesson_id uuid not null,
    primary key (group_id, lesson_id),
    foreign key (group_id, course_id)
        references group_courses (group_id, course_id) on delete cascade,
    foreign key (lesson_id, course_id)
        references lessons (id, course_id) on delete cascade
);
create index group_lesson_access_lesson_idx on group_lesson_access (lesson_id);
