alter table items add column hint varchar(500) check (btrim(hint) <> '');
