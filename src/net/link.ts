// The host screen's link to the Signal Party server. The rules still run here, in the host's
// browser (src/state/game.ts); the server only runs the phone side: it hands the round's questions
// to every team phone, marks the answers, and shows each phone the board snapshot sent from here.
//
// Without a server (a plain static copy of the game), the link reports 'offline' and the host types
// each team's correct count by hand, exactly as before phones existed.

import { useSyncExternalStore } from 'react';
import { remainingOf } from '../core/engine';
import { GameState, GameStore, TEAM_COLORS, TIMER_MS, getBoard } from '../state/game';

export interface ServerItem { qid: string; text: string; given: string; expected: string | null; correct: boolean | null }
export interface ServerTeam {
  id: string;
  status: 'not started' | 'answering' | 'submitted' | 'auto-locked';
  claimed: boolean;
  connected: boolean;
  submission: { items: ServerItem[]; score: number; total: number; elapsedMs: number; source: string } | null;
}
export interface ServerSpecial {
  id: string; teamId: string; text: string; status: 'open' | 'answered' | 'timeout' | 'cancelled';
  given: string; expected: string | null; correct: boolean | null; endsAt: number;
}
export interface HostView {
  serverNow: number;
  round: { runId: number; name: string; phase: 'running' | 'closing' | 'locked'; endsAt: number; durationMs: number; total: number; questions: { id: string; text: string; type: string; options?: string[] }[] } | null;
  allActiveSubmitted: boolean;
  teams: ServerTeam[];
  specials: ServerSpecial[];
  bank: { rounds: { index: number; name: string; seconds: number; count: number }[]; specials: { id: string; text: string }[]; error: string[] | null; warnings: string[] };
  urls: string[];
}

export type LinkMode = 'checking' | 'live' | 'lost' | 'locked' | 'offline';
export interface LinkState {
  mode: LinkMode;
  view: HostView | null;
  /** Where team phones join: the laptop's network address when the host screen runs on the laptop itself. */
  joinUrl: string | null;
  error: string | null;
}

const KEY_LS = 'signalparty.hostKey';
export const JOIN_LS = 'signalparty.joinUrl';
let state: LinkState = { mode: 'checking', view: null, joinUrl: null, error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<LinkState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const getLink = () => state;
export function useLink(): LinkState {
  return useSyncExternalStore(subscribe, getLink);
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  const k = localStorage.getItem(KEY_LS);
  if (k) h['x-host-key'] = k;
  return h;
}

export function setHostKey(key: string) {
  localStorage.setItem(KEY_LS, key.trim());
  void poll();
}

const ADDR_LS = 'signalparty.joinAddress';

/** True when the host page is opened on the laptop itself, so phones need one of its network addresses. */
export function hostIsLocal(): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
}

/** The laptop can be on wifi and run a hotspot at once; the host picks which network the phones use. */
export function setJoinAddress(url: string) {
  localStorage.setItem(ADDR_LS, url);
  if (state.view) set({ joinUrl: joinUrlFor(state.view) });
  localStorage.setItem(JOIN_LS, state.joinUrl ?? '');
}

function joinUrlFor(view: HostView): string {
  // Phones cannot reach "localhost": give them the laptop's hotspot or wifi address instead.
  if (hostIsLocal() && view.urls.length) {
    const chosen = localStorage.getItem(ADDR_LS);
    return `${chosen && view.urls.includes(chosen) ? chosen : view.urls[0]}/join`;
  }
  return `${location.origin}/join`;
}

let everLive = false;
async function poll() {
  try {
    const res = await fetch('api/host/state', { headers: headers(), cache: 'no-store' });
    if (res.status === 401) return set({ mode: 'locked' });
    const ct = res.headers.get('content-type') ?? '';
    if (!res.ok || !ct.includes('json')) return set({ mode: everLive ? 'lost' : 'offline' });
    const view = (await res.json()) as HostView;
    everLive = true;
    const joinUrl = joinUrlFor(view);
    // The projector window shows the same join code; it reads it from here.
    if (joinUrl !== state.joinUrl) localStorage.setItem(JOIN_LS, joinUrl);
    set({ mode: 'live', view, joinUrl });
  } catch {
    set({ mode: everLive ? 'lost' : 'offline' });
  }
}

export async function hostAction(name: string, body: object = {}): Promise<{ ok: boolean; error?: string | string[] | null; warning?: string }> {
  try {
    const res = await fetch(`api/host/${name}`, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
    const json = await res.json();
    if (!res.ok) return { ok: false, error: json.error ?? 'Request failed' };
    return json;
  } catch {
    return { ok: false, error: 'The Signal Party server is not reachable.' };
  }
}

export async function hostGet<T>(name: string): Promise<T | null> {
  try {
    const res = await fetch(`api/host/${name}`, { headers: headers(), cache: 'no-store' });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export function clearLinkError() {
  set({ error: null });
}

// ---------------------------------------------------------------- game -> phones

/** The board as the phones see it. Names and colours come from the setup list before the game starts,
 *  so teams can pick their name on the phone while the host is still in the lobby. */
export function snapshot(s: GameState) {
  if (s.phase === 'setup') {
    return {
      phase: 'setup', round: 0, rounds: s.setup.rounds, roundPhase: null, moverId: null, timer: null, qualifiers: [],
      teams: s.setup.names.map((n, i) => ({
        id: i + 1, name: n.trim() || `Team ${i + 1}`, color: TEAM_COLORS[i], status: 'active', slot: null, toGo: null, correct: 0, lastCorrect: null,
      })),
    };
  }
  const board = getBoard(s.boardCfg);
  return {
    phase: s.phase, round: Math.min(s.round, s.rounds), rounds: s.rounds, roundPhase: s.roundPhase, moverId: s.mover?.teamId ?? null,
    timer: s.timer.stage ? { stage: s.timer.stage, endsAt: s.timer.running ? s.timer.endsAt : null } : null,
    qualifiers: s.qualifiers,
    teams: s.teams.map((t) => ({
      id: t.id, name: t.name, color: t.color, status: t.status, slot: t.slot ?? null,
      toGo: t.status === 'active' ? remainingOf(board, t) : 0, correct: t.totalCorrect,
      lastCorrect: s.registeredMoves[t.id]?.correct ?? null,
    })),
  };
}

let started = false;
/** Starts polling the server and wires the host's game to it. Safe to call more than once. */
export function startLink(store: GameStore) {
  if (started) return;
  started = true;
  void poll();
  window.setInterval(() => void poll(), 1000);

  let prev = store.get();
  let runForRound: { round: number; runId: number | null } | null = null;
  let appliedRun: number | null = null;
  // The quick question sent to a phone, and the special ids that already existed when it was sent,
  // so an older answer from the same team is never mistaken for this one.
  let quick: { key: string; before: Set<string> } | null = null;
  let sendTimer: number | null = null;
  let lastSent = '';
  const sendSnapshot = () => {
    if (sendTimer != null) return;
    sendTimer = window.setTimeout(() => {
      sendTimer = null;
      if (state.mode !== 'live') return;
      const body = JSON.stringify(snapshot(store.get()));
      if (body === lastSent) return;
      lastSent = body;
      void hostAction('game', { game: JSON.parse(body) });
    }, 250);
  };

  store.subscribe(() => {
    const s = store.get();
    if (state.mode !== 'live') {
      prev = s;
      return;
    }
    sendSnapshot();
    // A reset back to the lobby is a new event for the phones: everyone signs in again.
    if (prev.phase !== 'setup' && s.phase === 'setup') void hostAction('new-event');
    // Rapid fire on the host starts the same round on every phone, with the same clock.
    if (s.phase === 'playing' && s.roundPhase === 'RAPID_FIRE' && prev.roundPhase !== 'RAPID_FIRE') {
      runForRound = { round: s.round, runId: null };
      void (async () => {
        const body = { roundIndex: s.round - 1, seconds: TIMER_MS.rapid / 1000 };
        let r = await hostAction('start-round', body);
        if (!r.ok) {
          await hostAction('lock-now');
          await new Promise((res) => setTimeout(res, 1800));
          r = await hostAction('start-round', body);
        }
        if (!r.ok) set({ error: `Phones did not get the round: ${String(r.error)}` });
      })();
    }
    // Results open: close the phones' round so every answer is in and marked.
    if (s.roundPhase === 'RESULT_CONFIRM' && prev.roundPhase !== 'RESULT_CONFIRM' && state.view?.round?.phase === 'running') {
      void hostAction('lock-now');
    }
    // A Chance or Noise space: that team's phone gets one question.
    const p = s.pending;
    const key = p?.kind === 'quick' ? `${s.round}:${p.teamId}:${p.node}:${s.log.length}` : null;
    if (p?.kind === 'quick' && key && !quick) {
      quick = { key, before: new Set(state.view?.specials.map((x) => x.id) ?? []) };
      void hostAction('push-special', { teamId: `T${p.teamId}`, specialId: 'next' }).then((r) => {
        if (!r.ok) set({ error: `The quick question did not reach the phone: ${String(r.error)}` });
      });
    }
    if (!p || p.kind !== 'quick') {
      if (quick) {
        // The host resolved it by hand: take the question off the phone.
        const open = state.view?.specials.find((x) => x.status === 'open' && !quick!.before.has(x.id));
        if (open) void hostAction('cancel-special', { id: open.id });
      }
      quick = null;
    }
    prev = s;
  });

  // Server -> game: fill in the counts once the phones' round is locked, and resolve quick questions.
  subscribe(() => {
    const v = state.view;
    const s = store.get();
    if (state.mode !== 'live' || !v) return;
    if (runForRound && runForRound.runId == null && v.round && v.round.phase !== 'locked' && s.round === runForRound.round) runForRound.runId = v.round.runId;
    if (s.roundPhase === 'RESULT_CONFIRM' && v.round?.phase === 'locked' && runForRound?.runId === v.round.runId && appliedRun !== v.round.runId) {
      appliedRun = v.round.runId;
      v.teams.forEach((t, i) => {
        const team = s.teams[i];
        if (team && team.status === 'active' && t.submission) store.enterResult(team.id, t.submission.score);
      });
    }
    const p = s.pending;
    if (p?.kind === 'quick' && quick) {
      const q = quick;
      const sp = v.specials.find((x) => x.teamId === `T${p.teamId}` && !q.before.has(x.id));
      if (sp && sp.status === 'answered' && sp.correct !== null) {
        quick = null;
        store.resolveQuick(sp.correct);
      } else if (sp && sp.status === 'timeout') {
        quick = null;
        store.resolveQuick(false);
      }
    }
  });
}
