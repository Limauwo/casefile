create table public.cases (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  case_number text not null,
  title text not null,
  description text,
  status text not null check (status in ('open', 'in_progress', 'closed')),
  priority text not null check (priority in ('low', 'medium', 'high', 'critical')),
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, id)
);

create index cases_user_created_at_idx on public.cases (user_id, created_at desc);

create table public.activities (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  occurred_at timestamptz not null default now(),
  action text not null check (
    action in ('create', 'update', 'status_change', 'priority_change', 'delete', 'system')
  ),
  description text not null,
  related_case_id uuid
);

create index activities_user_occurred_at_idx
  on public.activities (user_id, occurred_at desc);

create table public.notes (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  content text not null,
  related_case_id uuid,
  parent_note_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  position_x double precision not null default 0,
  position_y double precision not null default 0,
  foreign key (user_id, related_case_id)
    references public.cases (user_id, id) on delete cascade
);

create index notes_user_created_at_idx on public.notes (user_id, created_at desc);

alter table public.cases enable row level security;
alter table public.activities enable row level security;
alter table public.notes enable row level security;

revoke all on public.cases, public.activities, public.notes from anon;
grant select, insert, update, delete
  on public.cases, public.activities, public.notes to authenticated;

create policy "Users can read their own cases"
  on public.cases for select to authenticated using (auth.uid() = user_id);
create policy "Users can insert their own cases"
  on public.cases for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can update their own cases"
  on public.cases for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their own cases"
  on public.cases for delete to authenticated using (auth.uid() = user_id);

create policy "Users can read their own activities"
  on public.activities for select to authenticated using (auth.uid() = user_id);
create policy "Users can insert their own activities"
  on public.activities for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can update their own activities"
  on public.activities for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their own activities"
  on public.activities for delete to authenticated using (auth.uid() = user_id);

create policy "Users can read their own notes"
  on public.notes for select to authenticated using (auth.uid() = user_id);
create policy "Users can insert their own notes"
  on public.notes for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can update their own notes"
  on public.notes for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their own notes"
  on public.notes for delete to authenticated using (auth.uid() = user_id);

create or replace function public.save_casefile_state(
  p_cases jsonb,
  p_activities jsonb,
  p_notes jsonb
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication is required to save progress';
  end if;

  delete from public.activities where user_id = v_user_id;
  delete from public.notes where user_id = v_user_id;
  delete from public.cases where user_id = v_user_id;

  insert into public.cases (
    id, user_id, case_number, title, description, status, priority,
    due_date, created_at, updated_at, completed_at
  )
  select
    (item->>'id')::uuid,
    v_user_id,
    item->>'caseNumber',
    item->>'title',
    nullif(item->>'description', ''),
    item->>'status',
    item->>'priority',
    nullif(item->>'dueDate', '')::date,
    coalesce(nullif(item->>'createdAt', '')::timestamptz, now()),
    coalesce(nullif(item->>'updatedAt', '')::timestamptz, now()),
    nullif(item->>'completedAt', '')::timestamptz
  from jsonb_array_elements(coalesce(p_cases, '[]'::jsonb)) as case_items(item);

  insert into public.activities (
    id, user_id, occurred_at, action, description, related_case_id
  )
  select
    (item->>'id')::uuid,
    v_user_id,
    coalesce(nullif(item->>'timestamp', '')::timestamptz, now()),
    item->>'action',
    item->>'description',
    nullif(item->>'relatedCaseId', '')::uuid
  from jsonb_array_elements(coalesce(p_activities, '[]'::jsonb)) as activity_items(item);

  insert into public.notes (
    id, user_id, title, content, related_case_id, parent_note_ids,
    created_at, updated_at, position_x, position_y
  )
  select
    (item->>'id')::uuid,
    v_user_id,
    item->>'title',
    item->>'content',
    nullif(item->>'relatedCaseId', '')::uuid,
    array(
      select parent_id::uuid
      from jsonb_array_elements_text(coalesce(item->'parentNoteIds', '[]'::jsonb)) as parent_ids(parent_id)
    ),
    coalesce(nullif(item->>'createdAt', '')::timestamptz, now()),
    coalesce(nullif(item->>'updatedAt', '')::timestamptz, now()),
    coalesce(nullif(item->>'positionX', '')::double precision, 0),
    coalesce(nullif(item->>'positionY', '')::double precision, 0)
  from jsonb_array_elements(coalesce(p_notes, '[]'::jsonb)) as note_items(item);
end;
$$;

revoke all on function public.save_casefile_state(jsonb, jsonb, jsonb) from public;
grant execute on function public.save_casefile_state(jsonb, jsonb, jsonb) to authenticated;
