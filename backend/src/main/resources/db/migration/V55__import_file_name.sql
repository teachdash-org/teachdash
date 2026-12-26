alter table import_files add column file_name varchar(200);

comment on column import_files.file_name is
    'The cleaned name of the uploaded file (content-import R33). Null for imports made before the column and for names with nothing visible.';
