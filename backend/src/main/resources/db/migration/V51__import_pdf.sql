-- PDF import (#548): an import is now also a PDF, rendered into page images by a job.
alter table import_files
    add column failure_code text,
    add column render_job_id uuid, -- no foreign key: finished jobs are deleted
    add column render_attempt integer,
    alter column storage_key drop not null,
    drop constraint import_files_content_type_check,
    add constraint import_files_content_type_check
        check (content_type in ('image/jpeg', 'image/png', 'application/pdf')),
    drop constraint import_files_status_check,
    add constraint import_files_status_check check (status in ('processing', 'ready', 'failed')),
    drop constraint import_files_size_bytes_check,
    add constraint import_files_size_bytes_check check (size_bytes >= 0),
    add constraint import_files_failed_size_check check ((size_bytes = 0) = (status = 'failed')),
    add constraint import_files_failure_code_check check ((failure_code is not null) = (status = 'failed')),
    add constraint import_files_render_job_id_check check ((render_job_id is not null) = (status = 'processing')),
    add constraint import_files_render_attempt_check
        check (render_attempt is null or (status = 'processing' and render_attempt >= 1)),
    add constraint import_files_pdf_status_check check (status = 'ready' or content_type = 'application/pdf'),
    add constraint import_files_storage_key_null_check
        check ((storage_key is null) = (status = 'failed' or (status = 'ready' and content_type = 'application/pdf')));
