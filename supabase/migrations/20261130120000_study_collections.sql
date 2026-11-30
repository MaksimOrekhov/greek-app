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
