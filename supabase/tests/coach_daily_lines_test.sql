-- 0048: one coach line per person per day, written by the Edge Function only.
-- Run with: npm run db:test   (supabase test db, pgTAP)
begin;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'lina@test.local'),
  ('00000000-0000-0000-0000-0000000000e2', 'sami@test.local');

set local role service_role;
select lives_ok(
  $$insert into public.coach_daily_lines (user_id, line_date, pillar, lang, line) values
    ('00000000-0000-0000-0000-0000000000e1', '2027-01-01', 'family', 'en', 'Family is waiting for us.'),
    ('00000000-0000-0000-0000-0000000000e2', '2027-01-01', 'work', 'fr', null)$$,
  'the function can claim a day and write a line');
select throws_ok(
  $$insert into public.coach_daily_lines (user_id, line_date, pillar, lang) values
    ('00000000-0000-0000-0000-0000000000e1', '2027-01-01', 'fun', 'en')$$,
  '23505', null, 'a day can be claimed once');
select throws_ok(
  $$insert into public.coach_daily_lines (user_id, line_date, pillar, lang) values
    ('00000000-0000-0000-0000-0000000000e1', '2027-01-02', 'money', 'en')$$,
  '23514', null, 'unknown pillars are refused');
select throws_ok(
  $$update public.coach_daily_lines set line = repeat('x', 121)
    where user_id = '00000000-0000-0000-0000-0000000000e1'$$,
  '23514', null, 'a line stays short');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select results_eq(
  'select line from public.coach_daily_lines',
  $$values ('Family is waiting for us.'::text)$$,
  'a person reads only their own line');
select throws_ok(
  $$insert into public.coach_daily_lines (user_id, line_date, pillar, lang, line) values
    ('00000000-0000-0000-0000-0000000000e1', '2027-01-03', 'fun', 'en', 'mine')$$,
  '42501', null, 'the app cannot write a line');
select throws_ok(
  $$update public.coach_daily_lines set line = 'mine'$$,
  '42501', null, 'the app cannot change a line');
select throws_ok(
  $$delete from public.coach_daily_lines$$,
  '42501', null, 'the app cannot free a claimed day');

select throws_ok(
  $$delete from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'$$,
  '42501', null, 'the app cannot delete a profile to reset its limits');

set local role anon;
select throws_ok(
  'select line from public.coach_daily_lines',
  '42501', null, 'signed out people read nothing');

reset role;
delete from public.profiles where id = '00000000-0000-0000-0000-0000000000e1';
select is(
  (select count(*)::int from public.coach_daily_lines
   where user_id = '00000000-0000-0000-0000-0000000000e1'),
  0, 'the lines leave with the account');
select is(
  (select count(*)::int from public.coach_daily_lines
   where user_id = '00000000-0000-0000-0000-0000000000e2'),
  1, 'nobody else''s line does');

select * from finish();
rollback;
