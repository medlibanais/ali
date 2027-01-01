-- 0047: the Dusk theme value and user_goals.focus_pillar.
-- Run with: npm run db:test   (supabase test db, pgTAP)
begin;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'dina@test.local'),
  ('00000000-0000-0000-0000-0000000000d2', 'omar@test.local');

select has_column('public', 'user_goals', 'focus_pillar', 'user_goals has focus_pillar');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';

select lives_ok(
  $$update public.profiles set theme_preference = 'dusk'
    where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'a user can save Dusk');
select lives_ok(
  $$update public.profiles set theme_preference = 'neon'
    where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'Neon is still allowed');
select throws_ok(
  $$update public.profiles set theme_preference = 'plaid'
    where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23514', null, 'unknown themes are refused');

select lives_ok(
  $$update public.user_goals set focus_pillar = 'health'
    where user_id = '00000000-0000-0000-0000-0000000000d1'$$,
  'a user can save a focus pillar');
select throws_ok(
  $$update public.user_goals set focus_pillar = 'money'
    where user_id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23514', null, 'unknown pillars are refused');

-- RLS: another user's goals are out of reach.
update public.user_goals set focus_pillar = 'fun'
  where user_id = '00000000-0000-0000-0000-0000000000d2';
reset role;
select is(
  (select focus_pillar from public.user_goals
   where user_id = '00000000-0000-0000-0000-0000000000d2'),
  null, 'a user cannot change someone else''s focus pillar');
select is(
  (select focus_pillar from public.user_goals
   where user_id = '00000000-0000-0000-0000-0000000000d1'),
  'health', 'the own focus pillar was saved');

select * from finish();
rollback;
