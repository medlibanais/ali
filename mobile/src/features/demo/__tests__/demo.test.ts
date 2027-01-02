// Demo mode must be believable and, above all, sealed off: nothing it does may
// reach the network, the phone's storage or a real account's state.

const mockDevice = new Map<string, string>([['prayerlock.offline_queue', 'real queue']]);
jest.mock('react-native-mmkv', () => ({
  MMKV: class {
    getString = (k: string) => mockDevice.get(k);
    set = (k: string, v: string) => void mockDevice.set(k, v);
    delete = (k: string) => void mockDevice.delete(k);
    getAllKeys = () => [...mockDevice.keys()];
  },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@supabase/supabase-js', () => {
  const real = jest.requireActual('@supabase/supabase-js');
  return {
    ...real,
    createClient: (_url: string, _key: string, options: object) =>
      real.createClient('https://real.example', 'anon', {
        ...options,
        // Node 20, which CI runs, has no WebSocket of its own.
        realtime: { transport: class {} },
      }),
  };
});

const mockSignOutSteps: string[] = [];
jest.mock('../../../lib/notifications', () => ({
  unregisterDeviceForPush: async () => {
    const { isDemo } = jest.requireActual('../../../lib/demoMode');
    mockSignOutSteps.push(isDemo() ? 'push: demo' : 'push: real');
  },
}));
jest.mock('../../../avatar/renderCache', () => ({ clearPortraits: async () => undefined }));

/* eslint-disable import/first */
import { INITIAL_DRAFT, saveInterview } from '../../interview/interview';
import { DEMO_USER_ID, setDemo } from '../../../lib/demoMode';
import { kvStore } from '../../../lib/kvStore';
import { localDateOf } from '../../../lib/offlineQueue';
import { supabase } from '../../../lib/supabase';
import { endsAccount } from '../../../store/accountScope';
import { demoStarted, logout, sessionSwitching } from '../../../store/slices/authSlice';
import { resetDemoServer } from '../server';
/* eslint-enable import/first */

const network = jest.fn(async () => new Response('[]', { status: 200 }));
const today = localDateOf(new Date());

beforeEach(() => {
  global.fetch = network as unknown as typeof fetch;
  network.mockClear();
  resetDemoServer();
  setDemo(true);
});
afterEach(() => setDemo(false));
// Its timer would outlive the test.
afterAll(() => supabase.auth.stopAutoRefresh());

it('answers reads from the sample data without the network', async () => {
  const { data } = await supabase.from('daily_scores').select('*').eq('user_id', DEMO_USER_ID).lte('score_date', today).order('score_date');
  const rows = data as { score_date: string; overall: number; xp_earned: number }[];
  expect(rows[rows.length - 1].score_date).toBe(today);
  const month = rows.slice(-28).map((r) => r.overall);
  expect(new Set(month).size).toBeGreaterThan(10);
  const { data: progress } = await supabase.from('gamification').select('*').eq('user_id', DEMO_USER_ID).maybeSingle();
  expect(progress).toMatchObject({ current_streak: 20 });
  // The 20 days of the streak are all there.
  expect(rows.slice(-21).filter((r) => r.xp_earned > 0).length).toBeGreaterThanOrEqual(20);
  expect(network).not.toHaveBeenCalled();
});

it('says the sample person is signed in, and cannot change the account', async () => {
  const { data } = await supabase.auth.getUser('token');
  expect(data.user?.id).toBe(DEMO_USER_ID);
  expect(network).not.toHaveBeenCalled();
});

it('shows nothing of another account', async () => {
  const { data } = await supabase.from('profiles').select('*').eq('id', 'someone-else').maybeSingle();
  expect(data).toBeNull();
});

it('finishes and undoes a quest in memory, with a level-up on the way', async () => {
  const levels: boolean[] = [];
  for (const id of ['demo-call', 'demo-dinner']) {
    const { data } = await supabase.rpc('complete_quest', { p_quest_id: id });
    levels.push((data as { level_up: boolean }).level_up);
  }
  expect(levels).toEqual([false, true]);
  const score = async () =>
    ((await supabase.from('daily_scores').select('*').eq('score_date', today).single()).data as { family: number }).family;
  expect(await score()).toBe(100);
  await supabase.rpc('undo_quest_completion', { p_quest_id: 'demo-call' });
  expect(await score()).toBe(50);
  expect(network).not.toHaveBeenCalled();
});

it('refuses every other write, call and upload', async () => {
  const answers = await Promise.all([
    supabase.from('profiles').update({ first_name: 'x' }).eq('id', DEMO_USER_ID),
    supabase.from('messages').insert({ content: 'x' }),
    supabase.from('quests').delete().eq('id', 'demo-call'),
    supabase.rpc('send_cheer', {}),
    supabase.functions.invoke('generate-quests', { body: {} }),
  ]);
  for (const { error } of answers) expect(error).not.toBeNull();
  expect(network).not.toHaveBeenCalled();
});

it('neither reads nor changes what the phone has stored', () => {
  expect(kvStore.getString('prayerlock.offline_queue')).toBeUndefined();
  kvStore.set('prayerlock.offline_queue', 'demo queue');
  kvStore.delete('prayerlock.offline_queue');
  kvStore.set('note', 'demo');
  setDemo(false);
  expect(kvStore.getString('prayerlock.offline_queue')).toBe('real queue');
  expect(kvStore.getString('note')).toBeUndefined();
});

it('uses the network again once it is over', async () => {
  setDemo(false);
  await supabase.from('profiles').select('*');
  expect(network).toHaveBeenCalledTimes(1);
});

it('empties the store on the way in and out', () => {
  expect(endsAccount(demoStarted(), 'real')).toBe(true);
  expect(endsAccount(sessionSwitching(), DEMO_USER_ID)).toBe(true);
});

it('signs the real person out completely when asked from inside the demo', async () => {
  setDemo(false);
  saveInterview('real', { step: 'hello', skipped: [], draft: INITIAL_DRAFT });
  const kept = kvStore.keys().filter((k) => k.includes('real'));
  expect(kept).toHaveLength(1);
  setDemo(true);
  const state = { auth: { userId: DEMO_USER_ID } } as never;
  await logout()(jest.fn(), () => state, undefined);
  // The phone's push registration is removed on the real server, and the
  // real person's half-finished interview leaves with them.
  expect(mockSignOutSteps).toEqual(['push: real']);
  expect(kvStore.getString(kept[0])).toBeUndefined();
});
