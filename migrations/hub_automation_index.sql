-- When each account's clock automations (shared/automations.ts) should next be looked at (server/hubAutomations.ts).
-- One row per account and hub that has a time, overdue or calendar rule switched on; FamilyHub's row is the owner's.
create table if not exists public.hub_automation_index (
  user_id integer not null,
  hub text not null check (hub in ('life', 'work', 'family')),
  next_at timestamptz not null default now(),
  primary key (user_id, hub)
);
create index if not exists hub_automation_index_next_idx on public.hub_automation_index (next_at);
alter table public.hub_automation_index enable row level security;
