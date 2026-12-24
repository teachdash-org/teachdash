alter table items add column max_attempts smallint check (max_attempts between 1 and 10);

alter table answers add column attempts integer not null default 1 check (attempts >= 1);
