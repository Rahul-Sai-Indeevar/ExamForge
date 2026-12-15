-- ---------------------------------------------------------------------------
-- Private bucket for uploaded question papers. Safe to re-run.
-- The server uses the service-role key for uploads; PDFs are never public.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-papers', 'question-papers', false, 15728640, array['application/pdf'])
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
