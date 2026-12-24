create table teacher_plans (
    teacher_id  uuid        not null constraint teacher_plans_pkey primary key
                            constraint teacher_plans_teacher_fk references users (id) on delete cascade,
    plan_code   text        not null constraint teacher_plans_plan_fk references plans (code),
    valid_until date,
    updated_at  timestamptz not null
);

insert into teacher_plans (teacher_id, plan_code, valid_until, updated_at)
select u.id, (select code from plans order by rank desc limit 1), null, now()
from users u
where u.role = 'TEACHER';
