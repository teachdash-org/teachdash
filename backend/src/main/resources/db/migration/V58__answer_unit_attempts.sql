alter table answers add column unit_attempts jsonb;
alter table answers add column complete boolean not null default true;
