-- Normalize legacy signed storage URLs in `news.image_url` to permanent public
-- URLs.
--
-- The `images` bucket is public, so signed URLs add nothing but break
-- `next/image` (their path is `/storage/v1/object/sign/...`, which the image
-- allow-list does not cover) and expire when the storage signing key is
-- rotated. Rewrite them in place; rows that already use public URLs or
-- external hosts are untouched.

begin;

update public.news
set image_url = regexp_replace(
  image_url,
  '^https://([^/]+)/storage/v1/object/sign/([^?]+)\?.*$',
  'https://\1/storage/v1/object/public/\2'
)
where image_url like '%/storage/v1/object/sign/%';

commit;
