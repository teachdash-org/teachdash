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
