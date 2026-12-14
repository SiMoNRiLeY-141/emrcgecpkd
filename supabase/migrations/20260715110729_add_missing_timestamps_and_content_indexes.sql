-- Re-create of the remote migration `add_missing_timestamps_and_content_indexes`.
--
-- Adds the descending created_at indexes the listing queries rely on, so the
-- live project and a fresh project agree on the index set.

begin;

create index if not exists idx_committee_created_at
  on public.committee (created_at desc);

create index if not exists idx_news_created_at
  on public.news (created_at desc);

create index if not exists idx_members_created_at
  on public.members (created_at desc);

create index if not exists idx_maintenance_requests_created_at
  on public.maintenance_requests (created_at desc);

commit;
