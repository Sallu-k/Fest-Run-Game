// The pieces of the Signal Party host screen around the board: the top navigation, the team
// leaderboard, the round and turn cards, the phone card with the join QR code, and the turn banner
// with the one big next-step button.

import { useMemo, useState, type ReactNode } from 'react';
import { remainingOf } from '../core/engine';
import { GameState, GameStore, TIMER_MS, currentTeam, getBoard } from '../state/game';
import { MAP_STYLES, setViewPrefs } from '../state/mapStore';
import { useLink, type LinkState } from '../net/link';
import { qrMatrix } from '../net/qr';
import { rankTeams } from '../phone/rank';
import { RulesList } from './Setup';
import { TeamIcon } from './symbols';
import { beep, timerRemaining, useNow, useTitle, useViewPrefs } from './hooks';

export type Tab = 'lobby' | 'game' | 'teams' | 'questions' | 'results';

// ---------------------------------------------------------------- small parts

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className={`sp-logo ${small ? 'small' : ''}`} role="img" aria-label="Signal Party">
      <span aria-hidden="true">SIGNAL</span>
      <span aria-hidden="true">PARTY</span>
    </div>
  );
}

export function Qr({ text, size = 168 }: { text: string; size?: number }) {
  const m = useMemo(() => qrMatrix(text), [text]);
  const n = m.length + 8;
  const d = m.flatMap((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
  return (
    <svg className="sp-qr" width={size} height={size} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={`QR code to join: ${text}`} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#111" />
    </svg>
  );
}

const ICONS: Record<Tab, ReactNode> = {
  lobby: <path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z" />,
  game: <path d="M7 8h10a5 5 0 0 1 4.6 7l-1 2.4a2.4 2.4 0 0 1-4 .6L15 16H9l-1.6 2a2.4 2.4 0 0 1-4-.6l-1-2.4A5 5 0 0 1 7 8Zm0 3v2H5v1.6h2V17h1.6v-2.4H11V13H8.6v-2Zm9 1a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm2.6 2.4a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z" />,
  teams: <path d="M8 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm8.5 1.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM1.5 19c0-3.6 3-6 6.5-6s6.5 2.4 6.5 6v1h-13Zm14.2-5.2c3.3-.2 6.8 1.7 6.8 5.2v1h-6v-1c0-2-.3-3.6-.8-5.2Z" />,
  questions: <path d="M12 3c4.8 0 8 1.4 8 3.2S16.8 9.4 12 9.4 4 8 4 6.2 7.2 3 12 3Zm-8 6.2c1.6 1.3 4.6 2 8 2s6.4-.7 8-2v3.6c0 1.8-3.2 3.2-8 3.2s-8-1.4-8-3.2Zm0 6.6c1.6 1.3 4.6 2 8 2s6.4-.7 8-2v2C20 19.6 16.8 21 12 21s-8-1.4-8-3.2Z" />,
  results: <path d="M6 3h12v2h3v3a5 5 0 0 1-4.2 4.9A6 6 0 0 1 13 16.9V19h4v2H7v-2h4v-2.1a6 6 0 0 1-3.8-4A5 5 0 0 1 3 8V5h3Zm-1 4v1a3 3 0 0 0 1.2 2.4C6.1 9.6 6 8.8 6 8V7Zm14 0h-1v1c0 .8-.1 1.6-.2 2.4A3 3 0 0 0 19 8Z" />,
};
const TAB_LABEL: Record<Tab, string> = { lobby: 'Lobby', game: 'Game', teams: 'Teams', questions: 'Questions', results: 'Results' };

function liveLabel(link: LinkState): { cls: string; title: string; text: string } {
  const joined = link.view?.teams.filter((t) => t.claimed).length ?? 0;
  const connected = link.view?.teams.filter((t) => t.connected).length ?? 0;
  switch (link.mode) {
    case 'live':
      return { cls: '', title: 'Live', text: `${connected} of ${joined} phones connected` };
    case 'lost':
      return { cls: 'warn', title: 'Server lost', text: 'Check the laptop running it' };
    case 'locked':
      return { cls: 'warn', title: 'Host key needed', text: 'Enter it in the Lobby' };
    case 'checking':
      return { cls: 'off', title: 'Connecting…', text: 'Looking for the server' };
    default:
      return { cls: 'off', title: 'No phones', text: 'Scores typed by the host' };
  }
}

// ---------------------------------------------------------------- top navigation

export function TopNav({ s, store, tab, setTab }: { s: GameState; store: GameStore; tab: Tab; setTab: (t: Tab) => void }) {
  const link = useLink();
  const live = liveLabel(link);
  const [menu, setMenu] = useState(false);
  const [rules, setRules] = useState(false);
  const prefs = useViewPrefs();
  const title = useTitle();
  const editMap = () => {
    if (s.phase !== 'setup' && !window.confirm('The map is locked while a game is running. End the current game to edit the map?')) return;
    if (s.phase !== 'setup') store.reset();
    window.location.hash = '#/map';
  };
  return (
    <header className="sp-top">
      <Logo />
      <div className="sp-mode">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm-8 17c0-4 3.6-7 8-7s8 3 8 7v1H4Z" /></svg>
        <span>{title.event ? <><b>{title.event}</b>{title.game}</> : <><b>EVENT MODE</b>Teams · Tech quiz · Board race</>}</span>
      </div>
      <nav className="sp-tabs" aria-label="Host screens">
        {(Object.keys(TAB_LABEL) as Tab[]).map((k) => (
          <button key={k} className={`sp-tab ${tab === k ? 'on' : ''}`} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill="currentColor">{ICONS[k]}</svg>
            {TAB_LABEL[k]}
          </button>
        ))}
      </nav>
      <div className={`sp-live ${live.cls}`} role="status">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="30" height="30"><path d="M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /><circle cx="12" cy="19.5" r="1.8" fill="currentColor" /></svg>
        <span><b>{live.title}</b>{live.text}</span>
      </div>
      <div className="sp-menu-wrap">
        <button className="sp-gear" aria-label="Settings" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="m10.3 2h3.4l.6 2.7 1.9.8 2.4-1.5 2.4 2.4-1.5 2.4.8 1.9 2.7.6v3.4l-2.7.6-.8 1.9 1.5 2.4-2.4 2.4-2.4-1.5-1.9.8-.6 2.7h-3.4l-.6-2.7-1.9-.8-2.4 1.5-2.4-2.4 1.5-2.4-.8-1.9L1 13.7v-3.4l2.7-.6.8-1.9L3 5.4 5.4 3l2.4 1.5 1.9-.8ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" /></svg>
        </button>
        {menu && (
          <>
            <div className="sp-scrim" onClick={() => setMenu(false)} />
            <div className="sp-menu sp-panel">
              <label className="sp-field">
                Map style
                <select value={prefs.style} onChange={(e) => setViewPrefs({ style: e.target.value as typeof prefs.style })}>
                  {MAP_STYLES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </label>
              <label className="sp-check"><input type="checkbox" checked={prefs.follow} onChange={(e) => setViewPrefs({ follow: e.target.checked })} /> Camera follows the moving team</label>
              <label className="sp-check"><input type="checkbox" checked={prefs.calm} onChange={(e) => setViewPrefs({ calm: e.target.checked })} /> Calm mode (no looping animation)</label>
              <label className="sp-check"><input type="checkbox" checked={s.sound} onChange={(e) => { store.setSound(e.target.checked); if (e.target.checked) beep(880, 150); }} /> Timer beeps in the last 5 seconds</label>
              <label className="sp-check"><input type="checkbox" checked={s.autoAdvance} onChange={(e) => store.setAutoAdvance(e.target.checked)} /> Go to the next step when a timer ends</label>
              <div className="sp-menu-btns">
                <button className="sp-btn" onClick={() => window.open('#/projector', 'signalparty-projector', 'popup,width=1280,height=720')}>Open projector ↗</button>
                <button className="sp-btn" disabled={!store.canUndo()} onClick={() => store.undo()}>↩ Undo last action</button>
                <button className="sp-btn" onClick={() => { setMenu(false); setRules(true); }}>Rules</button>
                <button className="sp-btn" onClick={() => { setMenu(false); editMap(); }}>Edit map</button>
                <a className="sp-btn" href="#/balancer">Board balancer</a>
                <button className="sp-btn" onClick={() => void document.documentElement.requestFullscreen?.()}>Full screen</button>
              </div>
            </div>
          </>
        )}
      </div>
      {rules && (
        <div className="modal-backdrop" onClick={() => setRules(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="How to play" onClick={(e) => e.stopPropagation()}>
            <h2>How to play</h2>
            <RulesList />
            <div className="modal-actions"><button className="sp-btn gold" onClick={() => setRules(false)}>Close</button></div>
          </div>
        </div>
      )}
    </header>
  );
}

// ---------------------------------------------------------------- leaderboard

export function Leaderboard({ s, compact }: { s: GameState; compact?: boolean }) {
  const link = useLink();
  const [open, setOpen] = useState(true);
  const board = getBoard(s.boardCfg);
  const rows = rankTeams(
    s.teams.map((t) => ({ t, status: t.status, slot: t.slot ?? null, toGo: t.status === 'active' ? remainingOf(board, t) : 0, correct: t.totalCorrect })),
  );
  return (
    <section className={`sp-panel sp-board-list ${compact ? 'compact' : ''}`} aria-labelledby="lb-h">
      <h2 id="lb-h" className="sp-panel-head">
        <button className="sp-collapse" aria-expanded={open} onClick={() => setOpen(!open)}>
          Teams ({s.teams.length})
          <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"><path d={open ? 'm5 15 7-7 7 7' : 'm5 9 7 7 7-7'} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </h2>
      {open && (
        <ol className="sp-lb">
          {rows.map(({ t, toGo }, i) => {
            const phone = link.mode === 'live' ? link.view?.teams[t.id - 1] : undefined;
            const cur = s.mover?.teamId === t.id;
            return (
              <li key={t.id} className={`${cur ? 'cur' : ''} ${t.status !== 'active' ? 'done' : ''}`} style={{ ['--tc' as string]: t.color }}>
                <span className="sp-rank">{i + 1}</span>
                <span className="sp-team-pill">
                  <span className="sp-badge"><TeamIcon index={t.id - 1} size={compact ? 20 : 24} /></span>
                  <span className="sp-lb-name">
                    <b>{t.name}</b>
                    <small>
                      <span className="sp-star" aria-hidden="true">★</span> {t.totalCorrect}
                      <span className="sr-only"> correct answers</span>
                      {t.status === 'qualified' ? ` · finished #${t.slot}` : t.status === 'out' ? ' · withdrawn' : ` · ${toGo} to go`}
                    </small>
                  </span>
                  {i === 0 && s.phase !== 'setup' && (t.totalCorrect > 0 || t.status === 'qualified') && (
                    <svg className="sp-crown" role="img" aria-label="Leading" viewBox="0 0 24 24" width="26" height="26"><path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 11H5Z" fill="#ffd23f" stroke="#241a5e" strokeWidth="2" strokeLinejoin="round" /></svg>
                  )}
                </span>
                {phone && (
                  <span className={`sp-dot ${phone.connected ? 'on' : phone.claimed ? 'idle' : ''}`} title={phone.connected ? 'Phone connected' : phone.claimed ? 'Phone joined, not seen just now' : 'No phone joined'}>
                    <span className="sr-only">{phone.connected ? 'Phone connected' : phone.claimed ? 'Phone joined' : 'No phone'}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- right column cards

const PHASE_NAME: Partial<Record<GameState['roundPhase'], string>> = {
  ROUND_READY: 'Get ready',
  RAPID_FIRE: 'Tech quiz: answer on your phones',
  ANSWER_BUFFER: 'Answers closing',
  RESULT_CONFIRM: 'Checking the scores',
  MOVEMENT_READY: 'Scores are in',
  TEAM_MOVING: 'Teams on the move',
  PATH_DECISION: 'Teams on the move',
  SPECIAL_RESOLUTION: 'Teams on the move',
  CARD_DECISION: 'Teams on the move',
  TEAM_TURN_COMPLETE: 'Teams on the move',
  ROUND_COMPLETE: 'Round complete',
  GAME_COMPLETE: 'Game over',
};

export function RoundCard({ s }: { s: GameState }) {
  const title = s.phase === 'fallback' ? 'Final ranking' : s.phase === 'finished' ? 'Game over' : `Round ${Math.min(s.round, s.rounds)} / ${s.rounds}`;
  return (
    <div className="sp-round" role="status">
      <b>{title}</b>
      <span>{s.phase === 'playing' ? PHASE_NAME[s.roundPhase] : s.phase === 'fallback' ? 'Rounds are over: furthest teams win' : 'Thanks for playing!'}</span>
    </div>
  );
}

export function CurrentTurnCard({ s }: { s: GameState }) {
  const team = currentTeam(s);
  let note = 'All teams answer at the same time.';
  if (team) {
    const p = s.pending;
    note =
      p?.kind === 'route' ? 'Pick a path at the fork.'
        : p?.kind === 'quick' ? 'Answer the quick question on your team phone!'
          : p?.kind === 'cardConfirm' || p?.kind === 'target' || p?.kind === 'orth' ? 'Playing a card.'
            : s.roundPhase === 'TEAM_TURN_COMPLETE' ? 'Turn done.'
              : `Move ${s.mover?.stepsLeft ?? 0} space${s.mover?.stepsLeft === 1 ? '' : 's'}, or play a card.`;
  } else if (s.roundPhase === 'MOVEMENT_READY') note = 'Teams move one at a time, in this round’s order.';
  else if (s.roundPhase === 'ROUND_COMPLETE') note = 'Every team has moved.';
  else if (s.roundPhase === 'RESULT_CONFIRM') note = 'Check each team’s score before anyone moves.';
  return (
    <section className="sp-panel" aria-labelledby="turn-h">
      <h2 id="turn-h" className="sp-panel-head">{team ? 'Current turn' : 'This step'}</h2>
      <div className="sp-turn">
        {team ? (
          <span className="sp-team-pill big" style={{ ['--tc' as string]: team.color }}>
            <span className="sp-badge"><TeamIcon index={team.id - 1} size={28} /></span>
            <b>{team.name}</b>
          </span>
        ) : (
          <span className="sp-step-ico" aria-hidden="true">{s.roundPhase === 'RAPID_FIRE' || s.roundPhase === 'ANSWER_BUFFER' ? '?' : '★'}</span>
        )}
        <p>{note}</p>
      </div>
    </section>
  );
}

/** Phones: the join code before and between rounds, live answer progress during one. */
export function PhoneCard({ s }: { s: GameState }) {
  const link = useLink();
  if (link.mode === 'offline' || link.mode === 'checking') {
    return (
      <section className="sp-panel" aria-labelledby="ph-h">
        <h2 id="ph-h" className="sp-panel-head">Team phones</h2>
        <p className="sp-panel-body sp-small">
          {link.mode === 'checking' ? 'Looking for the Signal Party server…' : 'No game server here, so the host types each team’s score. Start the game with “npm start” on a laptop to let teams answer on their phones.'}
        </p>
      </section>
    );
  }
  const v = link.view;
  const inRound = s.phase === 'playing' && (s.roundPhase === 'RAPID_FIRE' || s.roundPhase === 'ANSWER_BUFFER') && v?.round && v.round.phase !== 'locked';
  if (inRound && v) {
    const teams = v.teams.slice(0, s.teams.length);
    const done = teams.filter((t) => t.status === 'submitted' || t.status === 'auto-locked').length;
    return (
      <section className="sp-panel" aria-labelledby="ph-h">
        <h2 id="ph-h" className="sp-panel-head sp-q-head"><span className="sp-q-ico" aria-hidden="true">?</span>Questions in progress</h2>
        <div className="sp-panel-body">
          <p className="sp-big-count"><b>{done}</b> of {teams.length} teams have answered</p>
          <ul className="sp-answer-grid">
            {s.teams.map((t, i) => {
              const st = teams[i]?.status ?? 'not started';
              return (
                <li key={t.id} className={st === 'submitted' || st === 'auto-locked' ? 'in' : st === 'answering' ? 'busy' : ''} style={{ ['--tc' as string]: t.color }} title={`${t.name}: ${st}`}>
                  <TeamIcon index={t.id - 1} size={20} />
                  <span className="sr-only">{t.name}: {st}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    );
  }
  const total = s.phase === 'setup' ? s.setup.names.length : s.teams.length;
  const joined = v?.teams.slice(0, total).filter((t) => t.claimed).length ?? 0;
  return (
    <section className="sp-panel" aria-labelledby="ph-h">
      <h2 id="ph-h" className="sp-panel-head">Scan to play</h2>
      <div className="sp-join">
        {link.joinUrl && <Qr text={link.joinUrl} size={132} />}
        <div>
          <p>Join with your team phone</p>
          {link.joinUrl && <p className="sp-url">{link.joinUrl.replace(/^https?:\/\//, '')}</p>}
          <p className={`sp-chip ${joined >= total ? 'ok' : ''}`}>{joined >= total ? '✓ ' : ''}Joined ({joined}/{total})</p>
        </div>
      </div>
    </section>
  );
}

export function HowItWorks() {
  return (
    <section className="sp-panel" aria-labelledby="how-h">
      <h2 id="how-h" className="sp-panel-head">How it works</h2>
      <ol className="sp-how">
        <li><span className="i q" aria-hidden="true">?</span>Answer tech questions</li>
        <li><span className="i ok" aria-hidden="true">✓</span>Each correct answer = 1 step</li>
        <li><span className="i go" aria-hidden="true">⚑</span>Move ahead on the board</li>
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------- turn banner

export function primaryAction(s: GameState, store: GameStore): { label: string; run: () => void } | null {
  if (s.phase !== 'playing') return null;
  switch (s.roundPhase) {
    case 'ROUND_READY':
      return { label: `Start round ${s.round}`, run: () => { store.startRapidFire(); beep(660, 90, 0.12, 'sine'); } };
    case 'RAPID_FIRE':
      return { label: 'Close answers', run: () => store.startAnswerBuffer() };
    case 'ANSWER_BUFFER':
      return { label: 'Show scores', run: () => store.startResultConfirm() };
    case 'RESULT_CONFIRM':
      return { label: 'Confirm scores', run: () => store.confirmResults() };
    case 'MOVEMENT_READY':
      return { label: 'Start moving', run: () => store.beginMovement() };
    case 'TEAM_TURN_COMPLETE':
      return { label: 'Next team', run: () => store.nextTeamMove() };
    case 'ROUND_COMPLETE':
      return { label: s.round >= s.rounds ? 'Finish game' : 'Next round', run: () => store.proceedRound() };
    default:
      if (s.mover && s.mover.decision === 'pending' && !s.pending) {
        const n = s.mover.stepsLeft;
        return { label: n ? `Move ${n} space${n === 1 ? '' : 's'}` : 'Stay put', run: () => store.chooseToMove() };
      }
      return null;
  }
}

export function TurnBanner({ s, store }: { s: GameState; store: GameStore }) {
  const link = useLink();
  const now = useNow(250);
  const team = currentTeam(s);
  const action = primaryAction(s, store);
  let title = '';
  let sub = '';
  if (s.phase === 'fallback') {
    title = 'Rounds are over';
    sub = 'Apply the final ranking in the panel.';
  } else if (s.phase === 'finished' || s.roundPhase === 'GAME_COMPLETE') {
    title = 'We have our winners!';
    sub = 'See the Results tab.';
  } else if (team) {
    title = `${team.name}’s turn`;
    sub =
      s.pending?.kind === 'route' ? 'Choose a path: click a glowing space or a path card.'
        : s.pending?.kind === 'quick' ? (link.mode === 'live' ? 'Quick question sent to their phone.' : 'Ask a quick question, then mark it.')
          : s.roundPhase === 'TEAM_TURN_COMPLETE' ? 'Turn done.' : 'Move, or play a card from the panel.';
  } else if (s.roundPhase === 'RAPID_FIRE' || s.roundPhase === 'ANSWER_BUFFER') {
    const left = Math.ceil(timerRemaining(s.timer, now) / 1000);
    title = s.roundPhase === 'RAPID_FIRE' ? 'Answer on your phones!' : 'Last answers…';
    sub = `${left}s left · ${TIMER_MS.rapid / 1000}s for 6 questions`;
  } else if (s.roundPhase === 'ROUND_READY') {
    title = `Round ${s.round} is ready`;
    sub = 'Every team answers the same questions at once.';
  } else if (s.roundPhase === 'RESULT_CONFIRM') {
    title = 'Scores are in';
    sub = link.mode === 'live' ? 'Phone scores are filled in. Correct any, then confirm.' : 'Enter each team’s correct answers.';
  } else if (s.roundPhase === 'MOVEMENT_READY') {
    title = 'Time to move';
    sub = 'Each correct answer is one step.';
  } else if (s.roundPhase === 'ROUND_COMPLETE') {
    title = `Round ${s.round} complete`;
    sub = s.round >= s.rounds ? 'That was the last round.' : 'On to the next round.';
  }
  const order = s.movementOrder;
  return (
    <div className="sp-banner" role="status">
      {team ? (
        <span className="sp-badge xl" style={{ ['--tc' as string]: team.color }}><TeamIcon index={team.id - 1} size={44} /></span>
      ) : (
        <span className="sp-badge xl neutral" aria-hidden="true">★</span>
      )}
      <div className="sp-banner-text">
        <b>{title}</b>
        <span>{sub}</span>
      </div>
      {s.phase === 'playing' && order.length > 1 && s.roundPhase !== 'RAPID_FIRE' && s.roundPhase !== 'ANSWER_BUFFER' && (
        <ol className="sp-order" aria-label="Moving order">
          {order.map((id, i) => (
            <li key={id} className={s.mover?.teamId === id ? 'cur' : i < s.movementIdx ? 'done' : ''}>
              <span className="sr-only">{s.teams.find((t) => t.id === id)?.name}</span>
            </li>
          ))}
        </ol>
      )}
      {action && (
        <button className="sp-btn gold big" onClick={action.run}>
          {action.label}
          <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}
    </div>
  );
}
