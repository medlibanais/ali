// Stands in for Supabase while demo mode is on: lib/supabase.ts sends every
// request here instead of to the internet. Reads are answered from the sample
// data, finishing a quest changes it in memory, anything else is refused. Only
// renewing or ending the real session still goes out (see lib/supabase.ts).

import i18n from '../../i18n';
import { DEMO_USER_ID } from '../../lib/demoMode';
import { localDateOf } from '../../lib/offlineQueue';
import { levelForXp } from '../../lib/levels';
import { sampleTables, scoreToday, type Row, type Tables } from './sampleData';

let tables: Tables | null = null;
let day = '';

/** Forgets everything the demo changed. */
export function resetDemoServer(): void {
  tables = null;
}

function data(): Tables {
  const today = localDateOf(new Date());
  if (!tables || day !== today) {
    day = today;
    tables = sampleTables(today, new Date());
  }
  return tables;
}

export interface DemoAnswer {
  status: number;
  body: unknown;
  /** Rows before the limit, for count requests. */
  total?: number;
}

const refused = (): DemoAnswer => ({ status: 400, body: { code: 'demo', message: i18n.t('demo.notSaved') } });

/** One PostgREST filter, e.g. score_date=gte.2027-01-01. Unknown ones match nothing. */
function matches(row: Row, column: string, filter: string): boolean {
  if (!(column in row)) return false;
  const dot = filter.indexOf('.');
  const [op, arg] = [filter.slice(0, dot), filter.slice(dot + 1)];
  const value = row[column];
  const text = String(value);
  switch (op) {
    case 'eq':
      return text === arg;
    case 'neq':
      return text !== arg;
    case 'gt':
      return text > arg;
    case 'gte':
      return text >= arg;
    case 'lt':
      return text < arg;
    case 'lte':
      return text <= arg;
    case 'is':
      return arg === 'null' ? value === null : text === arg;
    case 'in':
      return arg.slice(1, -1).split(',').map((v) => v.replace(/^"|"$/g, '')).includes(text);
    default:
      return false;
  }
}

const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function read(table: string, params: [string, string][], single: boolean): DemoAnswer {
  let rows = data()[table] ?? [];
  for (const [column, filter] of params) {
    // A filter on a joined table ("quest_completions.undone_at") is skipped.
    if (NOT_FILTERS.has(column) || column.includes('.')) continue;
    rows = rows.filter((row) => matches(row, column, filter));
  }
  const param = (name: string) => params.find(([key]) => key === name)?.[1];
  const [by, direction] = (param('order') ?? '').split(',')[0].split('.');
  if (by) {
    const sign = direction === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => sign * (Number(a[by]) - Number(b[by]) || String(a[by]).localeCompare(String(b[by]))));
  }
  const total = rows.length;
  const limit = Number(param('limit'));
  if (limit > 0) rows = rows.slice(0, limit);
  if (!single) return { status: 200, body: rows, total };
  return rows.length === 1
    ? { status: 200, body: rows[0], total }
    : { status: 406, body: { code: 'PGRST116', details: `The result contains ${rows.length} rows`, message: 'no single row' } };
}

function call(name: string, args: Row): DemoAnswer {
  const all = data();
  const progress = all.gamification[0];
  const quest = all.quests.find((q) => q.id === args.p_quest_id);
  const total = Number(progress.total_xp);
  const give = (xp: number) => {
    progress.total_xp = total + xp;
    progress.xp_today = Math.max(0, Number(progress.xp_today) + xp);
    progress.level = levelForXp(total + xp);
  };
  if (name === 'assign_daily_quests') return { status: 200, body: null };
  if (name === 'complete_quest' && quest) {
    const before = Number(progress.level);
    const xp = Number(quest.xp_reward);
    quest.quest_completions = [{ id: `demo-c-${String(quest.id)}`, completed_at: new Date().toISOString(), undone_at: null }];
    give(xp);
    return {
      status: 200,
      body: {
        quest_id: quest.id,
        xp_awarded: xp,
        total_xp: progress.total_xp,
        level: progress.level,
        level_up: Number(progress.level) > before,
        daily_score: scoreToday(all, day),
        current_streak: progress.current_streak,
        best_streak: progress.best_streak,
        new_badges: [],
      },
    };
  }
  if (name === 'undo_quest_completion' && quest) {
    const xp = Number(quest.xp_reward);
    quest.quest_completions = [];
    give(-xp);
    scoreToday(all, day);
    return { status: 200, body: { quest_id: quest.id, xp_refunded: xp, total_xp: progress.total_xp } };
  }
  return refused();
}

export function answer(method: string, url: string, accept: string, body: string | null): DemoAnswer {
  const { pathname, searchParams } = new URL(url);
  // "Who is signed in?" The answer is only used for filters, never stored.
  if (method === 'GET' && pathname.endsWith('/auth/v1/user')) {
    return { status: 200, body: { id: DEMO_USER_ID, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' } };
  }
  const rest = /\/rest\/v1\/(.+)$/.exec(pathname)?.[1];
  if (!rest) return refused();
  if (rest.startsWith('rpc/')) {
    return call(rest.slice(4), body ? (JSON.parse(body) as Row) : {});
  }
  if (method !== 'GET' && method !== 'HEAD') return refused();
  const params: [string, string][] = [];
  searchParams.forEach((value, key) => params.push([key, value]));
  return read(rest, params, accept.includes('vnd.pgrst.object'));
}

/** Same signature as fetch. */
export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const method = (init?.method ?? 'GET').toUpperCase();
  const accept = new Headers(init?.headers).get('accept') ?? '';
  const { status, body, total } = answer(method, url, accept, typeof init?.body === 'string' ? init.body : null);
  return new Response(method === 'HEAD' ? null : JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...(total === undefined ? null : { 'content-range': total > 0 ? `0-${total - 1}/${total}` : '*/0' }),
    },
  });
}
