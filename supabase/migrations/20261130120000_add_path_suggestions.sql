-- Community-suggested campus paths; submissions remain private until reviewed by an administrator.
create table if not exists public."PathSuggestion" (
  id text primary key,
  coordinates text not null,
  "submissionCount" integer not null default 1 check ("submissionCount" >= 1),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists "PathSuggestion_status_idx" on public."PathSuggestion"(status);
alter table public."PathSuggestion" enable row level security;
revoke all on table public."PathSuggestion" from anon, authenticated;
