-- Per-user spaced-repetition progress for Greek flashcards.
create table public.word_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  word_id text not null,
  due_at timestamptz not null,
  interval_days integer not null default 0 check (interval_days >= 0),
  repetitions integer not null default 0 check (repetitions >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  last_reviewed_at timestamptz not null default now(),
  introduced_at timestamptz,
  review_id uuid not null default gen_random_uuid(),
  primary key (user_id, word_id)
);

create table public.word_introductions (
  user_id uuid not null references auth.users (id) on delete cascade,
  word_id text not null,
  first_introduced_at timestamptz not null,
  primary key (user_id, word_id)
);

alter table public.word_progress enable row level security;

-- The API roles need explicit table access; RLS policies below still limit rows
-- to the signed-in user who owns them.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.word_progress to authenticated;
grant select, insert, update, delete on table public.word_introductions to authenticated;

create policy "Users can read their own word progress"
  on public.word_progress for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own word progress"
  on public.word_progress for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own word progress"
  on public.word_progress for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own word progress"
  on public.word_progress for delete to authenticated
  using ((select auth.uid()) = user_id);

alter table public.word_introductions enable row level security;
create policy "Users can read their own word introductions"
  on public.word_introductions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own word introductions"
  on public.word_introductions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own word introductions"
  on public.word_introductions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own word introductions"
  on public.word_introductions for delete to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.merge_word_progress(p_rows jsonb)
returns void language plpgsql security invoker set search_path = public
as $$
declare row_data record;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'p_rows must be an array'; end if;
  for row_data in select * from jsonb_to_recordset(p_rows) as x(
    user_id uuid, word_id text, due_at timestamptz, interval_days integer,
    repetitions integer, lapses integer, last_reviewed_at timestamptz,
    introduced_at timestamptz, review_id uuid
  ) loop
    if row_data.user_id is distinct from auth.uid() then raise exception 'user_id must match authenticated user'; end if;
    insert into public.word_progress(user_id, word_id, due_at, interval_days, repetitions, lapses, last_reviewed_at, introduced_at, review_id)
    values (row_data.user_id, row_data.word_id, row_data.due_at, row_data.interval_days, row_data.repetitions, row_data.lapses,
      row_data.last_reviewed_at, row_data.introduced_at, coalesce(row_data.review_id, gen_random_uuid()))
    on conflict (user_id, word_id) do update set
      due_at = case when (excluded.last_reviewed_at, excluded.review_id) > (public.word_progress.last_reviewed_at, public.word_progress.review_id) then excluded.due_at else public.word_progress.due_at end,
      interval_days = case when (excluded.last_reviewed_at, excluded.review_id) > (public.word_progress.last_reviewed_at, public.word_progress.review_id) then excluded.interval_days else public.word_progress.interval_days end,
      repetitions = case when (excluded.last_reviewed_at, excluded.review_id) > (public.word_progress.last_reviewed_at, public.word_progress.review_id) then excluded.repetitions else public.word_progress.repetitions end,
      lapses = case when (excluded.last_reviewed_at, excluded.review_id) > (public.word_progress.last_reviewed_at, public.word_progress.review_id) then excluded.lapses else public.word_progress.lapses end,
      last_reviewed_at = greatest(excluded.last_reviewed_at, public.word_progress.last_reviewed_at),
      review_id = case when (excluded.last_reviewed_at, excluded.review_id) > (public.word_progress.last_reviewed_at, public.word_progress.review_id) then excluded.review_id else public.word_progress.review_id end,
      introduced_at = case
        when public.word_progress.introduced_at is null then excluded.introduced_at
        when excluded.introduced_at is null then public.word_progress.introduced_at
        else least(public.word_progress.introduced_at, excluded.introduced_at) end
      ;
  end loop;
end; $$;

create or replace function public.merge_word_introductions(p_rows jsonb)
returns void language plpgsql security invoker set search_path = public
as $$
declare row_data record;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'p_rows must be an array'; end if;
  for row_data in select * from jsonb_to_recordset(p_rows) as x(user_id uuid, word_id text, first_introduced_at timestamptz) loop
    if row_data.user_id is distinct from auth.uid() then raise exception 'user_id must match authenticated user'; end if;
    insert into public.word_introductions(user_id, word_id, first_introduced_at)
    values (row_data.user_id, row_data.word_id, row_data.first_introduced_at)
    on conflict(user_id, word_id) do update set first_introduced_at = least(public.word_introductions.first_introduced_at, excluded.first_introduced_at);
  end loop;
end; $$;

revoke all on function public.merge_word_progress(jsonb) from public, anon;
revoke all on function public.merge_word_introductions(jsonb) from public, anon;
grant execute on function public.merge_word_progress(jsonb) to authenticated;
grant execute on function public.merge_word_introductions(jsonb) to authenticated;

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

-- Study 2.3. The existing dictionary and review tables remain the source of word data.
create function public.valid_study_collection_field(field jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(field) = 'object'
    and jsonb_typeof(field->'at') = 'number'
    and field->>'at' ~ '^[0-9]{1,16}$'
    and field->>'revision' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    and field ? 'value'
    then (field->>'at')::bigint between 1 and 8640000000000000
    else false end
$$;

create function public.newer_study_collection_field(previous jsonb, incoming jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select case when incoming is null then previous
    when previous is null or
      ((incoming->>'at')::bigint, (incoming->>'revision')::uuid) >
      ((previous->>'at')::bigint, (previous->>'revision')::uuid)
    then incoming else previous end
$$;

create table public.study_collections (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  name jsonb not null check (public.valid_study_collection_field(name)
    and jsonb_typeof(name->'value') = 'string'
    and length(btrim(name->>'value')) between 1 and 60 and name->>'value' = btrim(name->>'value')),
  priority jsonb check (priority is null or (public.valid_study_collection_field(priority)
    and (priority->>'value' in ('focus', 'normal', 'later')) is true)),
  deleted jsonb check (deleted is null or (public.valid_study_collection_field(deleted) and deleted->'value' = 'true'::jsonb)),
  primary key (user_id, id)
);

create table public.study_collection_words (
  user_id uuid not null,
  collection_id uuid not null,
  word_id text not null check (length(word_id) between 1 and 256),
  membership jsonb not null check (public.valid_study_collection_field(membership) and jsonb_typeof(membership->'value') = 'boolean'),
  primary key (user_id, collection_id, word_id),
  foreign key (user_id, collection_id) references public.study_collections(user_id, id) on delete cascade
);

create table public.study_category_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (length(category) between 1 and 120),
  priority jsonb not null check (public.valid_study_collection_field(priority)
    and (priority->>'value' in ('focus', 'normal', 'later')) is true),
  primary key (user_id, category)
);

alter table public.study_collections enable row level security;
alter table public.study_collection_words enable row level security;
alter table public.study_category_preferences enable row level security;
revoke all on public.study_collections, public.study_collection_words, public.study_category_preferences from public, anon, authenticated;
grant select on public.study_collections, public.study_collection_words, public.study_category_preferences to authenticated;
create policy "Read own collections" on public.study_collections for select to authenticated using ((select auth.uid()) = user_id);
create policy "Read own collection words" on public.study_collection_words for select to authenticated using ((select auth.uid()) = user_id);
create policy "Read own category preferences" on public.study_category_preferences for select to authenticated using ((select auth.uid()) = user_id);

create function public.merge_study_collections(p_user_id uuid, p_kind text, p_rows jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  item record;
  removed jsonb;
begin
  if owner_id is null or owner_id is distinct from p_user_id then raise exception 'user_id must match authenticated user'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'p_rows must be an array'; end if;
  if jsonb_array_length(p_rows) > 100 then raise exception 'at most 100 collection records per request'; end if;

  if p_kind = 'collections' then
    for item in select * from jsonb_to_recordset(p_rows) as data(id uuid, name jsonb, priority jsonb, deleted jsonb) order by id loop
      insert into public.study_collections as current_value(user_id, id, name, priority, deleted)
      values (owner_id, item.id, item.name, item.priority, item.deleted)
      on conflict (user_id, id) do update set
        name = public.newer_study_collection_field(current_value.name, excluded.name),
        priority = public.newer_study_collection_field(current_value.priority, excluded.priority),
        deleted = public.newer_study_collection_field(current_value.deleted, excluded.deleted)
      where current_value.deleted is null;
    end loop;
  elsif p_kind = 'words' then
    for item in select * from jsonb_to_recordset(p_rows) as data(collection_id uuid, word_id text, membership jsonb)
      order by collection_id, word_id loop
      select deleted into removed from public.study_collections
        where id = item.collection_id and user_id = owner_id for update;
      if not found then raise exception 'collection is not owned by user'; end if;
      if removed is not null then continue; end if;
      insert into public.study_collection_words as current_value(user_id, collection_id, word_id, membership)
      values (owner_id, item.collection_id, item.word_id, item.membership)
      on conflict (user_id, collection_id, word_id) do update set
        membership = public.newer_study_collection_field(current_value.membership, excluded.membership);
    end loop;
  elsif p_kind = 'categories' then
    for item in select * from jsonb_to_recordset(p_rows) as data(category text, priority jsonb) order by category loop
      insert into public.study_category_preferences as current_value(user_id, category, priority)
      values (owner_id, item.category, item.priority)
      on conflict (user_id, category) do update set
        priority = public.newer_study_collection_field(current_value.priority, excluded.priority);
    end loop;
  else
    raise exception 'unknown collection record type';
  end if;
end
$$;

revoke all on function public.merge_study_collections(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.merge_study_collections(uuid, text, jsonb) to authenticated;
