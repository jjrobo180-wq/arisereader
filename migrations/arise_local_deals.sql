-- Arise Local deals, coupons and reports (Dec 13, 2026; server/local.ts, shared/localDeals.ts).
-- Read and written only by the server with the service key: RLS on, no policies (like local_reviews).
create table if not exists public.local_deals (
  id          uuid        primary key default gen_random_uuid(),
  user_id     bigint      not null,
  business    text        not null check (char_length(business) between 2 and 80),
  place_id    text        check (place_id is null or place_id ~ '^osm:[nwr][0-9]{1,15}$'),
  cat         text        not null default 'shopping',
  lat         double precision,
  lon         double precision,
  title       text        not null check (char_length(title) between 3 and 80),
  terms       text        not null default '' check (char_length(terms) <= 600),
  price_cents integer     check (price_cents is null or price_cents >= 0),
  was_cents   integer     check (was_cents is null or was_cents >= 0),
  pct_off     smallint    check (pct_off is null or pct_off between 1 and 95),
  code        text        not null default '' check (char_length(code) <= 40),
  url         text        not null default '' check (char_length(url) <= 300),
  starts      date,
  expires     date        not null,
  limit_note  text        not null default '' check (char_length(limit_note) <= 80),
  owner_ok    boolean     not null default false,
  hidden      boolean     not null default false,
  reports     integer     not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists local_deals_live on public.local_deals (expires) where not hidden;
create index if not exists local_deals_user on public.local_deals (user_id);
alter table public.local_deals enable row level security;

create table if not exists public.local_coupons (
  id          uuid        primary key default gen_random_uuid(),
  user_id     bigint      not null,
  store       text        not null check (char_length(store) between 2 and 80),
  code        text        not null check (char_length(code) between 2 and 40),
  what        text        not null check (char_length(what) between 3 and 140),
  url         text        not null default '' check (char_length(url) <= 300),
  cat         text,
  expires     date,
  hidden      boolean     not null default false,
  reports     integer     not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists local_coupons_live on public.local_coupons (created_at desc) where not hidden;
create index if not exists local_coupons_user on public.local_coupons (user_id);
alter table public.local_coupons enable row level security;

create table if not exists public.local_coupon_votes (
  coupon_id  uuid        not null references public.local_coupons(id) on delete cascade,
  user_id    bigint      not null,
  vote       smallint    not null check (vote in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (coupon_id, user_id)
);
alter table public.local_coupon_votes enable row level security;

create table if not exists public.local_reports (
  kind       text        not null check (kind in ('deal', 'coupon')),
  item_id    uuid        not null,
  user_id    bigint      not null,
  reason     text        not null default '' check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  primary key (kind, item_id, user_id)
);
alter table public.local_reports enable row level security;
