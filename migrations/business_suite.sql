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

-- Part 2 (Dec 12, 2026): pages, docs and projects, each its own row, with kept versions and shares.
create table if not exists public.biz_objects (
  id text primary key,
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  kind text not null,
  parent_id text,
  title text not null default '',
  body jsonb not null default '{}'::jsonb,
  text text not null default '',
  general text check (general in ('none', 'view', 'comment', 'edit')),
  version integer not null default 1,
  sort double precision not null default 0,
  created_by integer not null,
  created_at timestamptz not null default now(),
  updated_by integer not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by integer
);
create index if not exists biz_objects_workspace_idx on public.biz_objects (workspace_id);
create index if not exists biz_objects_parent_idx on public.biz_objects (parent_id);
alter table public.biz_objects enable row level security;

create table if not exists public.biz_object_versions (
  object_id text not null references public.biz_objects (id) on delete cascade,
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  version integer not null,
  title text not null default '',
  body jsonb not null default '{}'::jsonb,
  saved_by integer not null,
  saved_at timestamptz not null default now(),
  primary key (object_id, version)
);
alter table public.biz_object_versions enable row level security;

create table if not exists public.biz_shares (
  id text primary key,
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  object_id text not null references public.biz_objects (id) on delete cascade,
  to_kind text not null check (to_kind in ('user', 'team', 'link')),
  to_user integer,
  to_team text,
  level text not null check (level in ('view', 'comment', 'edit')),
  expires_at timestamptz,
  token text unique,
  password_hash text,
  created_by integer not null,
  created_at timestamptz not null default now()
);
create index if not exists biz_shares_workspace_idx on public.biz_shares (workspace_id);
alter table public.biz_shares enable row level security;

alter table public.biz_invites add column if not exists object_id text;
alter table public.biz_invites add column if not exists share_level text check (share_level in ('view', 'comment', 'edit'));

-- Part 3 (Dec 12, 2026): what happened (activity), each person's inbox (mentions, shares, comments), and comments.
create table if not exists public.biz_activity (
  id text primary key,
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  object_id text,
  actor integer not null,
  verb text not null,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index if not exists biz_activity_workspace_idx on public.biz_activity (workspace_id, at desc);
create index if not exists biz_activity_object_idx on public.biz_activity (object_id, at desc);
alter table public.biz_activity enable row level security;

create table if not exists public.biz_inbox (
  id text primary key,
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  user_id integer not null,
  kind text not null check (kind in ('mention', 'share', 'comment')),
  object_id text,
  actor integer not null,
  text text not null default '',
  at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists biz_inbox_user_idx on public.biz_inbox (user_id, workspace_id, at desc);
alter table public.biz_inbox enable row level security;

create table if not exists public.biz_comments (
  id text primary key,
  workspace_id text not null references public.biz_workspaces (id) on delete cascade,
  object_id text not null references public.biz_objects (id) on delete cascade,
  author integer not null,
  body text not null,
  mentions jsonb not null default '[]'::jsonb,
  at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  resolved boolean not null default false
);
create index if not exists biz_comments_object_idx on public.biz_comments (object_id, at);
alter table public.biz_comments enable row level security;

-- Part 4 (Dec 12, 2026): projects and tasks are items (kinds "project" and "task"); "assigned you" in the inbox.
alter table public.biz_inbox drop constraint if exists biz_inbox_kind_check;
alter table public.biz_inbox add constraint biz_inbox_kind_check check (kind in ('mention', 'share', 'comment', 'assign'));
