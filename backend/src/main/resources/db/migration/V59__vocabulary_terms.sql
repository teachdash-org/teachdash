-- Terms with definitions (vocabulary R12): a second kind of entry, for courses with no target language. No row is
-- updated. term_course_id has no foreign key: it outlives the course, so terms of deleted courses stay apart.
alter table vocabulary_entries add column kind varchar(4) not null default 'word';
alter table vocabulary_entries add column term_course_id uuid;
alter table vocabulary_entries alter column translation_language drop not null;
alter table vocabulary_entries add constraint vocabulary_entries_kind_check check (
    (kind = 'word' and translation_language is not null and term_course_id is null)
    or (kind = 'term' and translation_language is null and term_course_id is not null
        and (course_id is null or course_id = term_course_id)));
create unique index vocabulary_entries_term_uq
    on vocabulary_entries (student_id, term_course_id, translate(text, 'Ёё', 'Ее'))
    where kind = 'term';
