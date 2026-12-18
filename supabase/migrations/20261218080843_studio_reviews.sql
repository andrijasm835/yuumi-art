create table public.studio_reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  rating smallint not null check (rating between 1 and 5),
  comment text not null check (char_length(trim(comment)) between 1 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
alter table public.studio_reviews enable row level security;
revoke all on public.studio_reviews from public, anon, authenticated, service_role;
grant select, insert, update (status) on public.studio_reviews to service_role;
create index studio_reviews_status_date on public.studio_reviews (status, created_at desc);
