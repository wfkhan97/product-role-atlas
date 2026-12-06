-- The rewrite log (PLAN.md, "The rewrite log", 2026-12-05): what people type under "What should be different?" on the
-- projects, to see why a set of three missed.
-- Project: gradbuddy-catalog (qqkzbzwmpkrmlicoxijy), the one web/config.js points at. Applied by the owner in the SQL
-- editor (or the Supabase connector on the owner's word); never from a browser session. CONFIG.REWRITE_LOG_ENABLED stays
-- false until `list_tables` shows rewrite_log.
--
-- One new table, safe to run twice; nothing of an earlier file changes. The browser writes it with the publishable key
-- (web/capture.js rewriteLog), one row per rewrite sent with a reason ("Write three new ones"; Try again after a failed
-- rewrite and "Tune these projects" write none): the reason (trimmed, at most 600 characters, the box's limit), the
-- tree's first role id, how many cards were on screen when it was sent and the capture visitor id. No email, no session
-- id, no account id, no project title. /api/open stores nothing. Anyone may insert; nobody reads it from the browser:
-- the owner reads it in the SQL editor with the service role.

create table if not exists public.rewrite_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor text check (visitor is null or visitor ~ '^[0-9a-f]{24}$'),
  text text not null check (char_length(text) between 1 and 600),
  role_id text check (role_id is null or role_id ~ '^[a-z][a-z0-9_.]{1,63}$'),
  cards smallint not null check (cards between 0 and 3)
);
comment on table public.rewrite_log is 'What a visitor typed under "What should be different?" on the projects: one row per rewrite sent with a reason. Insert only from the browser; no email.';
comment on column public.rewrite_log.visitor is 'The capture visitor id (localStorage capture.visitor), as on events.visitor.';
comment on column public.rewrite_log.text is 'The reason as sent, trimmed, at most 600 characters (Quests.LIMITS.feedback).';
comment on column public.rewrite_log.role_id is 'The tree''s first role id (the goal), the shape the state tables check; null when the tree had none.';
comment on column public.rewrite_log.cards is 'How many project cards were on screen when the rewrite was sent (0 to 3).';

create index if not exists rewrite_log_created_idx on public.rewrite_log (created_at);

alter table public.rewrite_log enable row level security;
revoke all on public.rewrite_log from anon, authenticated;
grant insert on public.rewrite_log to anon;
drop policy if exists "anyone may log a rewrite" on public.rewrite_log;
create policy "anyone may log a rewrite" on public.rewrite_log for insert to anon
  with check (char_length(text) between 1 and 600 and cards between 0 and 3);
