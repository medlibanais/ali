-- PrayerLock 0048: one short coach line per person per day.
--
-- Today shows one sentence from the Future Self under its headline. The coach
-- Edge Function claims the row of the day before it calls the AI provider, so
-- a second phone, a reopened app or a double request can never pay twice: at
-- most one paid call per person per local day. A claimed row whose line stays
-- null means the call failed; the app then shows its own sentence.
--
-- Only the Edge Function (service role) writes. The app may read its own rows.
--
-- It also closes a way around every daily limit: a person could delete and
-- recreate their own profile row, which cascades to the claimed day and to the
-- counted coach messages. 0031 closed the same hole for conversations. The app
-- never deletes profiles; deleting an account goes through the delete-account
-- Edge Function.

create table if not exists public.coach_daily_lines (
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- The day in profiles.timezone.
  line_date date not null,
  pillar text not null
    check (pillar in ('health', 'family', 'work', 'fun', 'spirituality')),
  lang text not null check (lang in ('en', 'fr', 'ar')),
  line text check (char_length(line) between 1 and 120),
  created_at timestamptz not null default now(),
  primary key (user_id, line_date)
);

alter table public.coach_daily_lines enable row level security;

drop policy if exists coach_daily_lines_select_own on public.coach_daily_lines;
create policy coach_daily_lines_select_own on public.coach_daily_lines
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.coach_daily_lines from public, anon, authenticated;
grant select on public.coach_daily_lines to authenticated;
grant select, insert, update, delete on public.coach_daily_lines to service_role;

revoke delete, truncate on public.profiles from anon, authenticated;
