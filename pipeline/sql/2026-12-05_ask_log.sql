-- The Ask log (PLAN.md, "The Ask log", 2026-12-05): what people type into Ask GradBuddy, to improve its router.
-- Project: gradbuddy-catalog (qqkzbzwmpkrmlicoxijy), the one web/config.js points at. Applied by the owner in the SQL
-- editor (or the Supabase connector on the owner's word); never from a browser session. CONFIG.ASK_LOG_ENABLED stays
-- false until `list_tables` shows ask_log.
--
-- One new table, safe to run twice; nothing of an earlier file changes. The browser writes it with the publishable key
-- (web/capture.js askLog), one row per step of one sentence, the steps joined by the ask id the browser makes once per
-- sentence sent: shown (a card), go ("Go there"), not_meant ("Not what you meant?"), none (nothing matched), error (the
-- request failed). Each row: the sentence (at most 200 characters), the screen the answer named (null on an error), the
-- answer's filled slots, the capture visitor id and the milliseconds since the sentence was sent. No email, no session
-- id, no account id. /api/ask stores nothing. Anyone may insert; nobody reads it from the browser: the owner reads it
-- in the SQL editor with the service role.

create table if not exists public.ask_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  ask_id uuid not null,
  visitor text check (visitor is null or visitor ~ '^[0-9a-f]{24}$'),
  text text not null check (char_length(text) between 1 and 200),
  screen text check (screen is null or screen ~ '^[a-z][a-z_]{1,23}$'),
  slots jsonb not null default '{}'::jsonb check (jsonb_typeof(slots) = 'object' and char_length(slots::text) <= 2000),
  event text not null check (event in ('shown', 'go', 'not_meant', 'none', 'error')),
  ms integer not null check (ms >= 0 and ms <= 3600000)
);
comment on table public.ask_log is 'What a visitor typed into Ask GradBuddy: one row per step of one sentence (shown, go, not_meant, none, error), joined by ask_id. Insert only from the browser; no email.';
comment on column public.ask_log.ask_id is 'A random v4 uuid the browser makes once per sentence sent; every step of that sentence carries it.';
comment on column public.ask_log.visitor is 'The capture visitor id (localStorage capture.visitor), as on events.visitor.';
comment on column public.ask_log.text is 'The sentence as sent, trimmed, at most 200 characters.';
comment on column public.ask_log.screen is 'The screen the answer named (jobs, projects, people, classes, roles, about) or none; null on an error.';
comment on column public.ask_log.slots is 'The answer''s filled slots as resolved in the browser (role as its id, company as the jobs file names it, the rest as the words): a json object, at most 2000 characters.';
comment on column public.ask_log.ms is 'Milliseconds from the press that sent the sentence (before the request) to this step, at most an hour.';

create index if not exists ask_log_ask_idx on public.ask_log (ask_id);
create index if not exists ask_log_created_idx on public.ask_log (created_at);

alter table public.ask_log enable row level security;
revoke all on public.ask_log from anon, authenticated;
grant insert on public.ask_log to anon;
drop policy if exists "anyone may log an ask" on public.ask_log;
create policy "anyone may log an ask" on public.ask_log for insert to anon
  with check (char_length(text) between 1 and 200 and event in ('shown', 'go', 'not_meant', 'none', 'error'));
