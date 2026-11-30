-- Study 2.2. Store each preference independently of the base review schedule.
create table public.word_preferences (
  user_id uuid not null references auth.users (id) on delete cascade,
  word_id text not null check (length(word_id) between 1 and 256),
  frequency text check (frequency in ('often', 'normal', 'rare', 'paused')),
  frequency_updated_ms bigint check (frequency_updated_ms between 1 and 8640000000000000),
  frequency_revision uuid,
  priority_queued_ms bigint,
  priority_updated_ms bigint check (priority_updated_ms between 1 and 8640000000000000),
  priority_revision uuid,
  primary key (user_id, word_id),
  check ((frequency_updated_ms is null) = (frequency_revision is null)),
  check ((frequency_updated_ms is null) = (frequency is null)),
  check ((priority_updated_ms is null) = (priority_revision is null)),
  check (priority_queued_ms is null or (priority_updated_ms is not null and priority_queued_ms between 1 and priority_updated_ms)),
  check (frequency_updated_ms is not null or priority_updated_ms is not null)
);

alter table public.word_preferences enable row level security;
revoke all on public.word_preferences from public, anon, authenticated;
grant select on public.word_preferences to authenticated;
create policy "Read own word preferences" on public.word_preferences
  for select to authenticated using ((select auth.uid()) = user_id);

create function public.merge_word_preferences(p_user_id uuid, p_rows jsonb)
returns setof public.word_preferences language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  item record;
  introduced boolean;
begin
  if owner_id is null or owner_id is distinct from p_user_id then
    raise exception 'user_id must match authenticated user';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'p_rows must be an array'; end if;
  if jsonb_array_length(p_rows) > 100 then raise exception 'at most 100 preferences per request'; end if;

  for item in select * from jsonb_to_recordset(p_rows) as row_data(
    word_id text, frequency text, frequency_updated_ms bigint, frequency_revision uuid,
    priority_queued_ms bigint, priority_updated_ms bigint, priority_revision uuid
  ) order by word_id collate "C" loop
    if item.priority_queued_ms is not null and
      (item.priority_updated_ms is null or item.priority_queued_ms not between 1 and item.priority_updated_ms) then
      raise exception 'invalid queue timestamp';
    end if;
    select exists (select 1 from public.word_introductions where user_id = owner_id and word_id = item.word_id)
      or exists (select 1 from public.word_progress where user_id = owner_id and word_id = item.word_id)
      into introduced;

    return query
      insert into public.word_preferences as current_value
        (user_id, word_id, frequency, frequency_updated_ms, frequency_revision, priority_queued_ms, priority_updated_ms, priority_revision)
      values (owner_id, item.word_id, item.frequency, item.frequency_updated_ms, item.frequency_revision,
        case when introduced then null else item.priority_queued_ms end, item.priority_updated_ms, item.priority_revision)
      on conflict (user_id, word_id) do update set
        (frequency, frequency_updated_ms, frequency_revision,
          priority_queued_ms, priority_updated_ms, priority_revision) = (
          select case when take_frequency then excluded.frequency else current_value.frequency end,
            case when take_frequency then excluded.frequency_updated_ms else current_value.frequency_updated_ms end,
            case when take_frequency then excluded.frequency_revision else current_value.frequency_revision end,
            case when introduced then null
              when take_priority then excluded.priority_queued_ms else current_value.priority_queued_ms end,
            case when take_priority then excluded.priority_updated_ms else current_value.priority_updated_ms end,
            case when take_priority then excluded.priority_revision else current_value.priority_revision end
          from (select
            excluded.frequency_updated_ms is not null and (current_value.frequency_updated_ms is null or
              (excluded.frequency_updated_ms, excluded.frequency_revision) > (current_value.frequency_updated_ms, current_value.frequency_revision))
              as take_frequency,
            excluded.priority_updated_ms is not null and (current_value.priority_updated_ms is null or
              (excluded.priority_updated_ms, excluded.priority_revision) > (current_value.priority_updated_ms, current_value.priority_revision))
              as take_priority
          ) as changes
        )
      returning current_value.*;
  end loop;
end;
$$;

revoke all on function public.merge_word_preferences(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.merge_word_preferences(uuid, jsonb) to authenticated;
