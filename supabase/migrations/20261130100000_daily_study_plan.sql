-- Study 2.1. The existing progress and introduction tables and RPCs remain available.
create table public.study_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  review_limit integer not null check (review_limit between 10 and 200 and review_limit % 5 = 0),
  new_limit integer not null check (new_limit between 0 and 30),
  adaptive boolean not null,
  time_zone text not null check (length(time_zone) between 1 and 100),
  updated_at_ms bigint not null check (updated_at_ms between 0 and 8640000000000000),
  revision uuid not null
);

create table public.study_reviews (
  user_id uuid not null references auth.users (id) on delete cascade,
  action_id uuid not null,
  word_id text not null check (length(word_id) between 1 and 256),
  reviewed_at timestamptz not null check (isfinite(reviewed_at)),
  study_day date not null check (isfinite(study_day)),
  kind text not null check (kind in ('primary', 'retry', 'initial')),
  primary key (user_id, action_id)
);
create index study_reviews_recent on public.study_reviews (user_id, reviewed_at, action_id);

create table public.study_extra_budget (
  user_id uuid not null references auth.users (id) on delete cascade,
  study_day date not null check (isfinite(study_day)),
  extra_reviews integer not null check (extra_reviews >= 0),
  primary key (user_id, study_day)
);

alter table public.study_settings enable row level security;
alter table public.study_reviews enable row level security;
alter table public.study_extra_budget enable row level security;

revoke all on public.study_settings, public.study_reviews, public.study_extra_budget from public, anon, authenticated;
grant select on public.study_settings, public.study_reviews, public.study_extra_budget to authenticated;

create policy "Read own study settings" on public.study_settings for select to authenticated using ((select auth.uid()) = user_id);
create policy "Read own study reviews" on public.study_reviews for select to authenticated using ((select auth.uid()) = user_id);
create policy "Read own study budget" on public.study_extra_budget for select to authenticated using ((select auth.uid()) = user_id);

create function public.merge_study_settings(p_user_id uuid, p_review_limit integer, p_new_limit integer, p_adaptive boolean,
  p_time_zone text, p_updated_at_ms bigint, p_revision uuid)
returns public.study_settings language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  merged public.study_settings;
begin
  if owner_id is null or owner_id is distinct from p_user_id then raise exception 'user_id must match authenticated user'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    raise exception 'invalid time zone';
  end if;
  insert into public.study_settings as current_settings
    (user_id, review_limit, new_limit, adaptive, time_zone, updated_at_ms, revision)
  values (owner_id, p_review_limit, p_new_limit, p_adaptive, p_time_zone, p_updated_at_ms, p_revision)
  on conflict (user_id) do update set
    review_limit = excluded.review_limit, new_limit = excluded.new_limit, adaptive = excluded.adaptive,
    updated_at_ms = excluded.updated_at_ms, revision = excluded.revision
  where (excluded.updated_at_ms, excluded.revision) > (current_settings.updated_at_ms, current_settings.revision);
  select * into strict merged from public.study_settings where user_id = owner_id;
  return merged;
end;
$$;

create function public.merge_study_extra_budget(p_user_id uuid, p_study_day date, p_extra_reviews integer)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  merged integer;
begin
  if owner_id is null or owner_id is distinct from p_user_id then raise exception 'user_id must match authenticated user'; end if;
  insert into public.study_extra_budget as budget (user_id, study_day, extra_reviews)
  values (owner_id, p_study_day, p_extra_reviews)
  on conflict (user_id, study_day) do update
    set extra_reviews = greatest(budget.extra_reviews, excluded.extra_reviews)
  returning extra_reviews into merged;
  return merged;
end;
$$;

create function public.merge_study_reviews(p_rows jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  item record;
begin
  if owner_id is null then raise exception 'authentication required'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'p_rows must be an array'; end if;
  if jsonb_array_length(p_rows) > 100 then raise exception 'at most 100 study reviews per request'; end if;
  -- Lock common words in consistent order across concurrent batches.
  for item in select * from jsonb_to_recordset(p_rows) as row_data(
    user_id uuid, word_id text, due_at timestamptz, interval_days integer,
    repetitions integer, lapses integer, last_reviewed_at timestamptz,
    introduced_at timestamptz, review_id uuid, study_day date, kind text
  ) order by word_id collate "C", last_reviewed_at, review_id loop
    if item.user_id is distinct from owner_id then raise exception 'user_id must match authenticated user'; end if;
    if item.introduced_at is null or not isfinite(item.introduced_at)
      or item.due_at is null or not isfinite(item.due_at) or item.due_at <= item.last_reviewed_at
      or item.interval_days is null or item.interval_days not between 0 and 365 then
      raise exception 'invalid study review progress';
    end if;
    insert into public.study_reviews (user_id, action_id, word_id, reviewed_at, study_day, kind)
    values (owner_id, item.review_id, item.word_id, item.last_reviewed_at, item.study_day, item.kind)
    on conflict (user_id, action_id) do nothing;
    if found then
      perform public.merge_word_progress(jsonb_build_array(to_jsonb(item)));
      perform public.merge_word_introductions(jsonb_build_array(jsonb_build_object(
        'user_id', owner_id, 'word_id', item.word_id, 'first_introduced_at', item.introduced_at
      )));
    end if;
  end loop;
end;
$$;

revoke all on function public.merge_study_settings(uuid, integer, integer, boolean, text, bigint, uuid) from public, anon, authenticated;
revoke all on function public.merge_study_extra_budget(uuid, date, integer) from public, anon, authenticated;
revoke all on function public.merge_study_reviews(jsonb) from public, anon, authenticated;
grant execute on function public.merge_study_settings(uuid, integer, integer, boolean, text, bigint, uuid) to authenticated;
grant execute on function public.merge_study_extra_budget(uuid, date, integer) to authenticated;
grant execute on function public.merge_study_reviews(jsonb) to authenticated;
