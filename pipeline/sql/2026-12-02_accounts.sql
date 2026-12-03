-- Accounts for everyone (PLAN.md, "Accounts for everyone", 2026-12-02). Project: gradbuddy-catalog
-- (qqkzbzwmpkrmlicoxijy), the one web/config.js points at. Applied after 2026-11-05_state.sql, by the owner (or the
-- Supabase connector on the owner's word); never from a browser session. CONFIG.ACCOUNTS_ENABLED stays false until
-- `list_tables` shows both tables below.
--
-- Additive only, and safe to run twice: new tables with `if not exists`, policies dropped and made again on the new
-- tables alone, comments rewritten. Nothing of 2026-11-05_state.sql changes but its tables' comments.
--
-- Two tables, every row a signed-in person's own (auth.uid()), read and written from the browser with the person's
-- token (web/state.js) under row-level security; nothing for anon; the service role for the owner's scripts.
--   resumes     one row per person: the résumé's text as the browser read it from the file, the file's name, its word
--               count, the hash the reads are keyed by, and the model read's answer for it. Kept until the person
--               presses Forget on About you (or the owner deletes the user); a new file replaces the row.
--   user_state  one row per person: what the browser keeps of the open flow as it keeps it, opaque (open_flow, the
--               answers; open_tree, the map, the projects, the pick and their marks), the guide's seen screens, the
--               ticks of each project's steps, and a small object of preferences (prefs, keys like "explore.level").
-- Forgetting (the button on About you) deletes the person's rows here and in the three tables of 2026-11-05_state.sql;
-- auth.users stays until the owner deletes it, and every row here goes with it (on delete cascade).

create table if not exists public.resumes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 100000),
  name text not null default '' check (char_length(name) <= 255),
  words integer not null default 0 check (words >= 0 and words <= 50000),
  resume_hash text check (resume_hash is null or resume_hash ~ '^[0-9a-f]{64}$'),
  inferred jsonb not null default '[]'::jsonb,
  ai_read boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pg_column_size(inferred) <= 16384)
);

create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  open_flow jsonb,
  open_tree jsonb,
  guide_seen jsonb not null default '{}'::jsonb,
  project_steps jsonb not null default '{}'::jsonb,
  prefs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (open_flow is null or pg_column_size(open_flow) <= 65536),
  check (open_tree is null or pg_column_size(open_tree) <= 1048576),
  check (pg_column_size(guide_seen) <= 8192),
  check (pg_column_size(project_steps) <= 32768),
  check (pg_column_size(prefs) <= 8192)
);

alter table public.resumes enable row level security;
alter table public.user_state enable row level security;

-- own rows only, for every verb; nothing for anon
drop policy if exists "resumes: own" on public.resumes;
create policy "resumes: own" on public.resumes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "user_state: own" on public.user_state;
create policy "user_state: own" on public.user_state for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.resumes, public.user_state from anon;
grant select, insert, update, delete on public.resumes, public.user_state to authenticated;

comment on table public.resumes is 'One row per signed-in person: the résumé text as read in the browser, its file name, word count, hash and model read. Kept until Forget.';
comment on column public.resumes.text is 'The résumé''s text, at most 100,000 characters. Deleted by Forget on About you.';
comment on table public.user_state is 'One row per signed-in person: the open flow''s answers and projects as the browser keeps them (opaque), the guide''s seen screens, step ticks, preferences.';
comment on column public.user_state.open_flow is 'localStorage open.flow as the browser keeps it, any version field included; read back through the same reader.';
comment on column public.user_state.open_tree is 'localStorage open.tree as the browser keeps it: the map, the projects, the pick and their marks.';
comment on column public.user_state.prefs is 'Small preferences keyed like "explore.level" (web/state.js PREF_RE); at most 40 keys.';

-- the tables of 2026-11-05_state.sql: their comments said the text is never kept; it is now, in public.resumes
comment on table public.profiles is 'One row per signed-in person: About-you answers, campus flag, the hash of the résumé on file. The text itself is in public.resumes.';
comment on table public.reads is 'One row per résumé (its hash) per role: the band, the skills with state and showing line, the gaps, the inferred ids. The résumé text is in public.resumes.';
