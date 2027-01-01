-- PrayerLock 0047: the Dusk theme and the user's focus pillar.
--
-- 1. 'dusk' becomes a valid profiles.theme_preference. Without this the app
--    cannot save the new default theme.
-- 2. Saved 'neon' values are cleared, once. The app uploads its default
--    theme by itself the first time a profile loads, so most of these rows
--    were never a choice. A device where someone did tap Neon remembers it
--    locally and uploads it again at the next launch.
-- 3. user_goals.focus_pillar: the pillar the user wants to work on first.
--    Null means "no preference". The existing goals_owner policy (owner
--    only) already covers the new column.
-- Idempotent: safe to run twice, except that step 2 would clear newer picks,
-- so it only runs while the old constraint is still in place.

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'profiles_theme_preference_check'
      and conrelid = 'public.profiles'::regclass
      and pg_get_constraintdef(oid) not like '%dusk%'
  ) then
    update public.profiles set theme_preference = null
      where theme_preference = 'neon';
  end if;
end $$;

alter table public.profiles
  drop constraint if exists profiles_theme_preference_check;

alter table public.profiles
  add constraint profiles_theme_preference_check
  check (
    theme_preference is null
    or theme_preference in (
      'dusk', 'neon', 'midnight', 'forest', 'ocean', 'parchment',
      'sunset', 'rose', 'lavender', 'ember'
    )
  );

alter table public.user_goals
  add column if not exists focus_pillar text;

alter table public.user_goals
  drop constraint if exists user_goals_focus_pillar_check;

alter table public.user_goals
  add constraint user_goals_focus_pillar_check
  check (
    focus_pillar is null
    or focus_pillar in ('health', 'family', 'work', 'fun', 'spirituality')
  );
