-- Harden data access, add server-side member enrollment and input constraints.
--
-- Goals:
--   * anon/authenticated may only read public content (news, committee).
--   * members and maintenance_requests are no longer writable (or readable) by
--     the browser; they are reachable only through server routes using the
--     service_role key.
--   * newsletter_subscribers keeps anon INSERT (no read).
--   * email is stored lowercase and unique so member lookups use an index.
--   * a small Postgres-backed rate limiter protects the write API routes.

begin;

-- ---------------------------------------------------------------------------
-- 1. Table privileges
-- ---------------------------------------------------------------------------
revoke all on table public.news from anon, authenticated;
grant select on table public.news to anon, authenticated;

revoke all on table public.committee from anon, authenticated;
grant select on table public.committee to anon, authenticated;

revoke all on table public.members from anon, authenticated;
revoke all on table public.maintenance_requests from anon, authenticated;

revoke all on table public.newsletter_subscribers from anon, authenticated;
grant insert on table public.newsletter_subscribers to anon, authenticated;

revoke all on sequence public.news_id_seq from anon, authenticated;
revoke all on sequence public.committee_id_seq from anon, authenticated;
revoke all on sequence public.members_id_seq from anon, authenticated;
revoke all on sequence public.maintenance_requests_id_seq from anon, authenticated;
-- Anon still inserts newsletter rows, so it needs the sequence, but nothing else.
revoke all on sequence public.newsletter_subscribers_id_seq from anon, authenticated;
grant usage on sequence public.newsletter_subscribers_id_seq to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Row level security policies
-- ---------------------------------------------------------------------------
drop policy if exists "Enable read access for all users" on public.news;
create policy "Public read news"
  on public.news for select
  to anon, authenticated
  using (true);

drop policy if exists "Enable read access for all users" on public.committee;
create policy "Public read committee"
  on public.committee for select
  to anon, authenticated
  using (true);

-- Member rows are served by /api/join-club through the service role only.
drop policy if exists "Allow public select" on public.members;
drop policy if exists "Allow public insert with validation" on public.members;

-- Maintenance rows are written by /api/maintenance through the service role only.
drop policy if exists "Allow public insert with validation" on public.maintenance_requests;

-- Newsletter signup is still an anon INSERT; reads must never be public.
drop policy if exists "Enable read access for all users" on public.newsletter_subscribers;
drop policy if exists "Allow public newsletter signup with email validation" on public.newsletter_subscribers;
create policy "Newsletter signup insert"
  on public.newsletter_subscribers for insert
  to anon, authenticated
  with check (
    email is not null
    and email::text ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
  );

-- ---------------------------------------------------------------------------
-- 3. Trigger function is not callable through PostgREST
-- ---------------------------------------------------------------------------
revoke all on function public.set_news_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Data constraints (existing rows already satisfy these)
-- ---------------------------------------------------------------------------
alter table public.members
  add constraint members_name_length
    check (char_length(btrim(name)) between 2 and 120),
  add constraint members_email_normalized
    check (
      email = btrim(email)
      and email = lower(email)
      and char_length(email) <= 254
      and email ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
    ),
  add constraint members_department_allowed
    check (department in ('CE', 'CSE', 'ECE', 'EEE', 'IT', 'ME')),
  add constraint members_batch_format
    check (batch ~ '^[0-9]{4}-[0-9]{4}$'),
  add constraint members_member_id_format
    check (member_id ~ '^EMRC-[0-9]{4}-[0-9]{3}$');

alter table public.maintenance_requests
  add constraint maintenance_requests_name_length
    check (char_length(btrim(name)) between 1 and 120),
  add constraint maintenance_requests_department_length
    check (char_length(btrim(department)) between 1 and 120),
  add constraint maintenance_requests_location_length
    check (char_length(btrim(location)) between 1 and 200),
  add constraint maintenance_requests_issue_length
    check (char_length(btrim(issue)) between 1 and 2000),
  add constraint maintenance_requests_status_allowed
    check (status in ('Pending', 'In Progress', 'Resolved', 'Rejected'));

alter table public.newsletter_subscribers
  add constraint newsletter_subscribers_email_normalized
    check (
      email::text = btrim(email::text)
      and email::text = lower(email::text)
      and email::text ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
    );

-- ---------------------------------------------------------------------------
-- 5. One member per email, and an index the lookup can actually use
-- ---------------------------------------------------------------------------
delete from public.members older
  using public.members newer
 where older.email = newer.email
   and older.id > newer.id;

alter table public.members
  add constraint members_email_key unique (email);

drop index if exists public.idx_members_email_lower;
drop index if exists public.idx_newsletter_subscribers_email_lower;

-- ---------------------------------------------------------------------------
-- 6. Rate limiting (server routes only)
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limit_events (
  id bigint generated always as identity primary key,
  bucket text not null,
  subject text not null,
  created_at timestamptz not null default now()
);

alter table public.rate_limit_events enable row level security;
revoke all on table public.rate_limit_events from anon, authenticated;

create index if not exists rate_limit_events_lookup_idx
  on public.rate_limit_events (bucket, subject, created_at desc);

create or replace function public.consume_rate_limit(
  p_bucket text,
  p_subject text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  if p_limit <= 0 or p_window_seconds <= 0 then
    return false;
  end if;

  delete from public.rate_limit_events
   where created_at < now() - make_interval(secs => p_window_seconds);

  select count(*)
    into v_count
    from public.rate_limit_events
   where bucket = p_bucket
     and subject = p_subject
     and created_at >= now() - make_interval(secs => p_window_seconds);

  if v_count >= p_limit then
    return false;
  end if;

  insert into public.rate_limit_events (bucket, subject)
  values (p_bucket, p_subject);

  return true;
end;
$$;

revoke all on function public.consume_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, text, integer, integer)
  to service_role;

-- ---------------------------------------------------------------------------
-- 7. Server-side member enrollment
-- ---------------------------------------------------------------------------
create or replace function public.join_club(
  p_name text,
  p_email text,
  p_department text,
  p_batch text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_department text := upper(btrim(coalesce(p_department, '')));
  v_batch text := btrim(coalesce(p_batch, ''));
  v_row public.members%rowtype;
  v_member_id text;
  v_year text := to_char(now(), 'YYYY');
  v_attempt integer;
begin
  if char_length(v_name) not between 2 and 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  if char_length(v_email) > 254
     or v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;

  if v_department not in ('CE', 'CSE', 'ECE', 'EEE', 'IT', 'ME') then
    raise exception 'invalid_department' using errcode = '22023';
  end if;

  if v_batch !~ '^[0-9]{4}-[0-9]{4}$' then
    raise exception 'invalid_batch' using errcode = '22023';
  end if;

  select * into v_row from public.members where email = v_email;

  if found then
    -- Only reveal the stored member ID when the submitted name matches.
    if lower(btrim(v_row.name)) <> lower(v_name) then
      raise exception 'member_details_mismatch' using errcode = 'P0001';
    end if;

    return jsonb_build_object(
      'member_id', v_row.member_id,
      'name', v_row.name,
      'email', v_row.email,
      'department', v_row.department,
      'batch', v_row.batch,
      'created', false
    );
  end if;

  for v_attempt in 1..12 loop
    v_member_id := 'EMRC-' || v_year || '-' ||
      lpad((floor(random() * 1000))::integer::text, 3, '0');

    begin
      insert into public.members (name, email, department, batch, member_id)
      values (v_name, v_email, v_department, v_batch, v_member_id)
      returning * into v_row;

      return jsonb_build_object(
        'member_id', v_row.member_id,
        'name', v_row.name,
        'email', v_row.email,
        'department', v_row.department,
        'batch', v_row.batch,
        'created', true
      );
    exception when unique_violation then
      -- Email was registered by a concurrent request: treat as a mismatch.
      if exists (select 1 from public.members where email = v_email) then
        raise exception 'member_details_mismatch' using errcode = 'P0001';
      end if;
      -- Otherwise the random member ID collided; try another.
    end;
  end loop;

  raise exception 'member_id_generation_failed' using errcode = 'P0001';
end;
$$;

revoke all on function public.join_club(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.join_club(text, text, text, text)
  to service_role;

commit;
