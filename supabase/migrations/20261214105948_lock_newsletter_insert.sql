-- Close the last anonymous write path.
--
-- Newsletter signup used to INSERT straight from the browser with the public
-- anon key, which meant the rate limiter on /api/subscribe could always be
-- bypassed by talking to PostgREST directly. The route now inserts with the
-- service role after validation and per-IP throttling, so anon gets no access
-- to the table or its sequence at all.

begin;

drop policy if exists "Newsletter signup insert" on public.newsletter_subscribers;

revoke all on table public.newsletter_subscribers from anon, authenticated;
revoke all on sequence public.newsletter_subscribers_id_seq from anon, authenticated;

commit;
