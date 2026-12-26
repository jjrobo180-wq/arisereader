-- Arise Local (server/local.ts, shared/local.ts): Arise's own reviews of places (OpenStreetMap ids like "osm:n123").
-- One review per person per place. Read and written only by the server with the service key (RLS on, no policies).
create table if not exists public.local_reviews (
  place_id   text        not null check (place_id ~ '^osm:[nwr][0-9]{1,15}$'),
  user_id    bigint      not null,
  author     text        not null default '',
  rating     smallint    not null check (rating between 1 and 5),
  body       text        not null default '' check (char_length(body) <= 1500),
  place_name text        not null default '',
  lat        double precision,
  lon        double precision,
  hidden     boolean     not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (place_id, user_id)
);
create index if not exists local_reviews_user on public.local_reviews (user_id);
alter table public.local_reviews enable row level security;
