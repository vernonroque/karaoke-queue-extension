-- Parties, guests and the song queue.
-- Clients can only read. Every change goes through the functions below.

create extension if not exists pg_cron;

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null references auth.users (id) on delete cascade,
  -- Bumped on every queue change, so clients only need to watch this one row.
  version bigint not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  ended_at timestamptz
);
create index on public.parties (host_id);

create table public.guests (
  party_id uuid not null references public.parties (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  primary key (party_id, user_id)
);

create table public.queue_entries (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties (id) on delete cascade,
  added_by uuid not null references auth.users (id) on delete cascade,
  singer text not null check (char_length(singer) between 1 and 40),
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (char_length(title) between 1 and 200),
  position bigint generated always as identity,
  status text not null default 'queued' check (status in ('queued', 'playing', 'done'))
);
create index on public.queue_entries (party_id, status, position);
create unique index one_song_on_stage on public.queue_entries (party_id) where status = 'playing';

create table public.search_cache (
  query text primary key,
  results jsonb not null,
  fetched_at timestamptz not null default now()
);

create table public.search_requests (
  user_id uuid not null references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);
create index on public.search_requests (user_id, requested_at);

-- Access rules -------------------------------------------------------------

create function public.is_party_member(p_party_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.parties where id = p_party_id and host_id = (select auth.uid())
  ) or exists (
    select 1 from public.guests where party_id = p_party_id and user_id = (select auth.uid())
  );
$$;

alter table public.parties enable row level security;
alter table public.guests enable row level security;
alter table public.queue_entries enable row level security;
alter table public.search_cache enable row level security;
alter table public.search_requests enable row level security;

create policy "Members read their party" on public.parties
  for select to authenticated using (public.is_party_member(id));
create policy "Members read their queue" on public.queue_entries
  for select to authenticated using (public.is_party_member(party_id));
create policy "Guests read their own name" on public.guests
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.parties, public.guests, public.queue_entries,
  public.search_cache, public.search_requests from anon, authenticated;
grant select on public.parties, public.guests, public.queue_entries to authenticated;
grant select, insert, update, delete on public.search_cache, public.search_requests to service_role;

-- Live updates -------------------------------------------------------------

create function public.bump_party_version()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.parties set version = version + 1
  where id = coalesce(new.party_id, old.party_id);
  return null;
end;
$$;

create trigger queue_changed after insert or update or delete on public.queue_entries
  for each row execute function public.bump_party_version();

alter publication supabase_realtime add table public.parties;

-- Host and guest actions ---------------------------------------------------

create function public.create_party()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_code text;
  -- No 0/O, 1/I/L: codes get read aloud and typed by hand.
  v_letters constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_bytes bytea;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;

  update public.parties set ended_at = now()
  where host_id = auth.uid() and ended_at is null;

  loop
    v_bytes := extensions.gen_random_bytes(6);
    select string_agg(substr(v_letters, get_byte(v_bytes, i) % 31 + 1, 1), '')
      into v_code from generate_series(0, 5) as i;
    insert into public.parties (code, host_id) values (v_code, auth.uid())
      on conflict (code) do nothing returning id into v_id;
    exit when v_id is not null;
  end loop;
  return v_id;
end;
$$;

create function public.join_party(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_name text := left(btrim(p_name), 40);
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if coalesce(v_name, '') = '' then raise exception 'Please enter your name.'; end if;

  select id into v_id from public.parties
  where code = upper(btrim(p_code)) and ended_at is null and expires_at > now();
  if v_id is null then raise exception 'That party was not found. Check the code and try again.'; end if;

  insert into public.guests (party_id, user_id, name) values (v_id, auth.uid(), v_name)
    on conflict (party_id, user_id) do update set name = excluded.name;
  return v_id;
end;
$$;

create function public.remove_entry(p_entry_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.queue_entries e using public.parties p
  where e.id = p_entry_id and p.id = e.party_id and e.status = 'queued'
    and auth.uid() in (e.added_by, p.host_id);
  if not found then raise exception 'That song can no longer be removed.'; end if;
end;
$$;

-- p_finished is the entry the caller believes is on stage (null for none).
-- If the stage has already moved on, nothing happens, so repeats are harmless.
create function public.advance_party(p_party_id uuid, p_finished uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_current uuid;
begin
  perform 1 from public.parties
  where id = p_party_id and host_id = auth.uid() and ended_at is null
  for update;
  if not found then raise exception 'Only the host can change the song.'; end if;

  select id into v_current from public.queue_entries
  where party_id = p_party_id and status = 'playing';
  if v_current is distinct from p_finished then return; end if;

  update public.queue_entries set status = 'done' where id = v_current;
  update public.queue_entries set status = 'playing' where id = (
    select id from public.queue_entries
    where party_id = p_party_id and status = 'queued'
    order by position limit 1
  );
end;
$$;

create function public.end_party(p_party_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.parties set ended_at = now(), version = version + 1
  where id = p_party_id and host_id = auth.uid() and ended_at is null;
$$;

-- Used only by the Edge Functions -------------------------------------------

create function public.enqueue_song(
  p_user_id uuid, p_party_id uuid, p_video_id text, p_title text, p_singer text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_host uuid;
  v_singer text;
  v_id uuid;
begin
  select host_id into v_host from public.parties
  where id = p_party_id and ended_at is null and expires_at > now()
  for update;
  if v_host is null then raise exception 'This party has ended.'; end if;

  if p_user_id = v_host then
    v_singer := coalesce(nullif(left(btrim(p_singer), 40), ''), 'Host');
  else
    select name into v_singer from public.guests
    where party_id = p_party_id and user_id = p_user_id;
    if v_singer is null then raise exception 'Please join the party first.'; end if;
    if (select count(*) from public.queue_entries
        where party_id = p_party_id and added_by = p_user_id and status = 'queued') >= 3 then
      raise exception 'You already have 3 songs waiting. Sing one first!';
    end if;
  end if;

  insert into public.queue_entries (party_id, added_by, singer, video_id, title)
  values (p_party_id, p_user_id, v_singer, p_video_id, left(p_title, 200))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.can_use_party(p_user_id uuid, p_party_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.parties p
    where p.id = p_party_id and p.ended_at is null and p.expires_at > now()
      and (p.host_id = p_user_id or exists (
        select 1 from public.guests g where g.party_id = p.id and g.user_id = p_user_id
      ))
  );
$$;

-- True if this person may make one more uncached YouTube search this hour.
create function public.take_search_slot(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  if (select count(*) from public.search_requests
      where user_id = p_user_id and requested_at > now() - interval '1 hour') >= 10 then
    return false;
  end if;
  insert into public.search_requests (user_id) values (p_user_id);
  return true;
end;
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_party_member(uuid), public.create_party(),
  public.join_party(text, text), public.remove_entry(uuid),
  public.advance_party(uuid, uuid), public.end_party(uuid) to authenticated;
grant execute on function public.enqueue_song(uuid, uuid, text, text, text),
  public.can_use_party(uuid, uuid), public.take_search_slot(uuid) to service_role;

-- Cleanup --------------------------------------------------------------------

select cron.schedule('delete-expired-karaoke-data', '15 * * * *', $$
  delete from public.parties where expires_at < now();
  delete from public.search_requests where requested_at < now() - interval '1 day';
  -- YouTube allows search results to be kept for at most 30 days.
  delete from public.search_cache where fetched_at < now() - interval '29 days';
$$);
