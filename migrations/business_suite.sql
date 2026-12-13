-- Arise Business Hub (Dec 12, 2026): companies, their people, teams and invites (server/business/).
-- Kept row by row, not as one file per hub, so many people can work at once and access can be checked per
-- person. Only the server reads and writes these (service key); row level security with no policies keeps
-- every browser out.

create table if not exists public.biz_workspaces (
  id text primary key,
  name text not null,
  color text not null default '#2f5bea',
  owner_id integer not null,
  created_at timestamptz not null default now(),
  settings jsonb not null default '{}'::jsonb
);
create index if not exists biz_workspaces_owner_idx on public.biz_workspaces (owner_id);
alter table public.biz_workspaces enable row level security;

create table if not exists public.biz_members (
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  user_id integer not null,
  role text not null check (role in ('owner', 'admin', 'manager', 'member', 'guest')),
  perms jsonb not null default '{"add": [], "remove": []}'::jsonb,
  title text not null default '',
  status text not null default 'active' check (status in ('active', 'removed')),
  joined_at timestamptz not null default now(),
  invited_by integer,
  primary key (workspace_id, user_id)
);
create index if not exists biz_members_user_idx on public.biz_members (user_id, status);
alter table public.biz_members enable row level security;

create table if not exists public.biz_invites (
  id text primary key,
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  email text,
  role text not null check (role in ('admin', 'manager', 'member', 'guest')),
  team_ids jsonb not null default '[]'::jsonb,
  created_by integer not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  max_uses integer not null default 1,
  uses integer not null default 0,
  revoked boolean not null default false
);
create index if not exists biz_invites_workspace_idx on public.biz_invites (workspace_id);
alter table public.biz_invites enable row level security;

create table if not exists public.biz_teams (
  id text primary key,
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  name text not null,
  color text not null default '#2f5bea',
  created_at timestamptz not null default now()
);
create index if not exists biz_teams_workspace_idx on public.biz_teams (workspace_id);
alter table public.biz_teams enable row level security;

create table if not exists public.biz_team_members (
  team_id text not null references public.biz_teams (id) on delete cascade,
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  user_id integer not null,
  lead boolean not null default false,
  primary key (team_id, user_id)
);
create index if not exists biz_team_members_workspace_idx on public.biz_team_members (workspace_id);
alter table public.biz_team_members enable row level security;
