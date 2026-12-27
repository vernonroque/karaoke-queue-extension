-- Fair turns: everyone waiting sings once per round, and extra songs wait for later rounds.

alter table public.parties add column fair_turns boolean not null default true;
-- Always recorded, even with fair turns off, so the host can switch at any time.
alter table public.queue_entries add column round integer not null default 1;

create or replace function public.enqueue_song(
  p_user_id uuid, p_party_id uuid, p_video_id text, p_title text, p_singer text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_host uuid;
  v_singer text;
  v_round integer;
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

  -- Latecomers join the current round, so they can't claim turns they missed.
  -- The host adds songs for other people, so those count by singer name.
  select greatest(
    1,
    max(round) filter (where status in ('playing', 'done')),
    max(round) filter (where added_by = p_user_id
      and (p_user_id <> v_host or lower(singer) = lower(v_singer))) + 1
  ) into v_round
  from public.queue_entries where party_id = p_party_id;

  insert into public.queue_entries (party_id, added_by, singer, video_id, title, round)
  values (p_party_id, p_user_id, v_singer, p_video_id, left(p_title, 200), v_round)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.remove_entry(p_entry_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_host uuid;
  v_removed public.queue_entries;
begin
  -- Locks the party first, like every other queue change, so rounds can't shift midway.
  select p.host_id into v_host
  from public.parties p join public.queue_entries e on e.party_id = p.id
  where e.id = p_entry_id and auth.uid() in (e.added_by, p.host_id)
  for update of p;

  delete from public.queue_entries
  where id = p_entry_id and status = 'queued' and auth.uid() in (added_by, v_host)
  returning * into v_removed;
  if v_removed.id is null then raise exception 'That song can no longer be removed.'; end if;

  -- The singer's later songs move up, so removing one doesn't cost them a turn.
  update public.queue_entries set round = round - 1
  where party_id = v_removed.party_id and status = 'queued' and round > v_removed.round
    and added_by = v_removed.added_by
    and (added_by <> v_host or lower(singer) = lower(v_removed.singer));
end;
$$;

create or replace function public.advance_party(p_party_id uuid, p_finished uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_fair boolean;
  v_current uuid;
begin
  select fair_turns into v_fair from public.parties
  where id = p_party_id and host_id = auth.uid() and ended_at is null
  for update;
  if not found then raise exception 'Only the host can change the song.'; end if;

  select id into v_current from public.queue_entries
  where party_id = p_party_id and status = 'playing';
  if v_current is distinct from p_finished then return; end if;

  update public.queue_entries set status = 'done' where id = v_current;
  -- Keep this order the same as toParty in shared/src/queue.ts.
  update public.queue_entries set status = 'playing' where id = (
    select id from public.queue_entries
    where party_id = p_party_id and status = 'queued'
    order by case when v_fair then round end, position limit 1
  );
end;
$$;

create function public.set_fair_turns(p_party_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.parties set fair_turns = p_on
  where id = p_party_id and host_id = auth.uid() and ended_at is null;
  if not found then raise exception 'Only the host can change how turns work.'; end if;
end;
$$;

revoke execute on function public.set_fair_turns(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_fair_turns(uuid, boolean) to authenticated;
