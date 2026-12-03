-- NexoTec · Servicio Social en Línea
-- Ejecuta este script UNA vez en Supabase: SQL Editor -> New query -> pega todo -> Run.
-- Crea la tabla donde se guarda la información compartida y el espacio para los archivos.

-- 1) Tabla con el estado del sistema (un solo registro con control de versiones)
create table if not exists public.app_state (
  id          int primary key,
  version     int not null default 1,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

alter table public.app_state enable row level security;
grant select, insert, update on public.app_state to anon, authenticated;

drop policy if exists "app_state lectura" on public.app_state;
drop policy if exists "app_state alta" on public.app_state;
drop policy if exists "app_state cambios" on public.app_state;
create policy "app_state lectura" on public.app_state for select to anon, authenticated using (id = 1);
create policy "app_state alta"    on public.app_state for insert to anon, authenticated with check (id = 1);
create policy "app_state cambios" on public.app_state for update to anon, authenticated using (id = 1) with check (id = 1);

-- 2) Espacio para los archivos que suben los estudiantes (PDF, JPG, PNG de hasta 5 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 5242880, array['application/pdf','image/jpeg','image/png','application/octet-stream'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "documentos leer" on storage.objects;
drop policy if exists "documentos subir" on storage.objects;
drop policy if exists "documentos reemplazar" on storage.objects;
drop policy if exists "documentos borrar" on storage.objects;
create policy "documentos leer"       on storage.objects for select to anon, authenticated using (bucket_id = 'documentos');
create policy "documentos subir"      on storage.objects for insert to anon, authenticated with check (bucket_id = 'documentos');
create policy "documentos reemplazar" on storage.objects for update to anon, authenticated using (bucket_id = 'documentos') with check (bucket_id = 'documentos');
create policy "documentos borrar"     on storage.objects for delete to anon, authenticated using (bucket_id = 'documentos');

-- Listo. La primera vez que alguien abra la página se cargan los datos de demostración.
