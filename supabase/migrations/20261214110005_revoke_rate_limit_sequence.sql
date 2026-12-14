-- Least privilege for the rate limiter's sequence.
--
-- Supabase's default privileges grant anon/authenticated USAGE, SELECT and
-- UPDATE on new sequences. The harden migration revoked that for every other
-- sequence but skipped rate_limit_events_id_seq because it was created there.
-- Nothing outside the service role has any business touching it.

begin;

revoke all on sequence public.rate_limit_events_id_seq from anon, authenticated;

commit;
