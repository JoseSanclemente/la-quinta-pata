create table if not exists memories (
  id           uuid primary key default gen_random_uuid(),
  x            real not null,
  y            real not null,
  color        text not null,
  media_type   text not null,
  media_url    text,
  text_content text,
  title        text,
  author       text,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);

alter table memories drop constraint if exists memories_xy_range;
alter table memories add constraint memories_xy_range check (x between 0 and 100 and y between 0 and 100);
alter table memories drop constraint if exists memories_media_type;
alter table memories add constraint memories_media_type check (media_type in ('text','image','video','audio'));
alter table memories drop constraint if exists memories_color_hex;
alter table memories add constraint memories_color_hex check (color ~ '^#[0-9a-fA-F]{6}$');
alter table memories drop constraint if exists memories_lengths;
alter table memories add constraint memories_lengths check (
  coalesce(char_length(title), 0) <= 120
  and coalesce(char_length(author), 0) <= 80
  and coalesce(char_length(text_content), 0) <= 5000
);
alter table memories drop constraint if exists memories_media_url;
alter table memories add constraint memories_media_url check (
  media_url is null
  or media_url like 'https://ngowavmhrqscqzvaqzwx.supabase.co/storage/v1/object/public/media/%'
);

alter table memories enable row level security;

revoke insert, update, delete on memories from anon, authenticated;
grant select on memories to anon, authenticated;
grant insert (x, y, color, media_type, media_url, text_content, title, author) on memories to anon, authenticated;

drop policy if exists "anyone can read memories" on memories;
create policy "anyone can read memories"
  on memories for select to anon, authenticated using (hidden = false);

drop policy if exists "anyone can add memories" on memories;
create policy "anyone can add memories"
  on memories for insert to anon, authenticated with check (hidden = false);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'memories'
  ) then
    alter publication supabase_realtime add table memories;
  end if;
end $$;

create table if not exists reports (
  memory_id  uuid not null references memories (id) on delete cascade,
  ip         text not null,
  created_at timestamptz not null default now(),
  primary key (memory_id, ip)
);
create index if not exists reports_ip_created_at on reports (ip, created_at);
alter table reports enable row level security;
revoke all on reports from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 52428800, array['image/*', 'video/*', 'audio/*'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "anyone can upload media" on storage.objects;
create policy "anyone can upload media"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'media');

drop policy if exists "anyone can read media" on storage.objects;
