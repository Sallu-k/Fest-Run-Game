import { useEffect, useRef, useState, type ReactNode } from 'react';
import { maxSlots, remainingOf } from '../core/engine';
import { CARD_INFO, CARD_TYPES, CardType } from '../core/types';
import { GameState, GameStore, coreOf, currentTeam, getBoard, renderWorld, targetInfo, tLabel } from '../state/game';
import { setViewPrefs } from '../state/mapStore';
import { clearLinkError, startLink, useLink } from '../net/link';
import { BoardCanvas, CanvasHandle } from './board/BoardCanvas';
import { themeOf } from './board/theme';
import { ControlBody } from './HostDock';
import { download, logToCsv, logToText } from './Log';
import { Lobby, QuestionsPage, ResultsPage, TeamsPage } from './pages';
import { CurrentTurnCard, HowItWorks, Leaderboard, PhoneCard, RoundCard, TopNav, TurnBanner, type Tab } from './shell';
import { TimerDriver, TimerHUD } from './Timer';
import { TeamIcon } from './symbols';
import { beep, getHostStore, useGame, useViewPrefs } from './hooks';

// ------------------------------------------------------------------ overrides

export function OverridesModal({ s, store, initialTab, onClose }: { s: GameState; store: GameStore; initialTab: 'card' | 'pos' | 'teams' | 'opts'; onClose: () => void }) {
  const board = getBoard(s.boardCfg);
  const [tab, setTab] = useState<'card' | 'pos' | 'teams' | 'opts'>(initialTab);
  const active = s.teams.filter((t) => t.status === 'active');
  const [teamId, setTeamId] = useState(s.mover?.teamId ?? active[0]?.id ?? 1);
  const [card, setCard] = useState<CardType>('isi');
  const [node, setNode] = useState('S1');
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>HOST OVERRIDES</h2>
        <div className="tabs">
          {([['card', 'Give card'], ['pos', 'Place team'], ['teams', 'Teams'], ['opts', 'Options']] as const).map(([k, l]) => (
            <button key={k} className={`btn small ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        {(tab === 'card' || tab === 'pos') && (
          <div className="field">
            <label>TEAM</label>
            <select className="select" value={teamId} onChange={(e) => setTeamId(Number(e.target.value))}>
              {active.map((t) => <option key={t.id} value={t.id}>T{t.id} {t.name}</option>)}
            </select>
          </div>
        )}
        {tab === 'card' && (
          <>
            <div className="field">
              <label>CARD (usable immediately)</label>
              <select className="select" value={card} onChange={(e) => setCard(e.target.value as CardType)}>
                {CARD_TYPES.map((c) => <option key={c} value={c}>{CARD_INFO[c].label}</option>)}
              </select>
            </div>
            <button className="btn primary" onClick={() => store.giveCard(teamId, card)}>Give card</button>
          </>
        )}
        {tab === 'pos' && (
          <>
            <div className="field">
              <label>SPACE</label>
              <select className="select" value={node} onChange={(e) => setNode(e.target.value)}>
                {board.nodes.map((n) => <option key={n.id} value={n.id}>{n.id}{n.special ? ` (${n.special.type})` : ''}</option>)}
              </select>
            </div>
            <button className="btn primary" onClick={() => store.setPosition(teamId, node)}>Move team there (no special triggers; its trail is reconstructed automatically)</button>
          </>
        )}
        {tab === 'teams' && (
          <div className="target-list">
            {s.teams.map((t) => (
              <div key={t.id} className="row">
                <TeamIcon index={t.id - 1} size={24} />
                <b>T{t.id}</b>
                <input className="input grow" defaultValue={t.name} maxLength={22} onBlur={(e) => store.renameTeam(t.id, e.target.value)} />
                <button className="btn small danger" disabled={t.status !== 'active'} onClick={() => window.confirm(`Withdraw T${t.id} ${t.name} from the game?`) && store.removeTeam(t.id)}>
                  Withdraw
                </button>
              </div>
            ))}
          </div>
        )}
        {tab === 'opts' && <OptionsTab s={s} store={store} />}
        <div className="modal-actions"><button className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

function OptionsTab({ s, store }: { s: GameState; store: GameStore }) {
  const prefs = useViewPrefs();
  return (
    <div className="target-list">
      <label className="row"><input type="checkbox" checked={s.sound} onChange={(e) => { store.setSound(e.target.checked); if (e.target.checked) beep(880, 150); }} /> Audible timer alerts (beeps in the last 5 seconds)</label>
      <label className="row"><input type="checkbox" checked={s.autoAdvance} onChange={(e) => store.setAutoAdvance(e.target.checked)} /> Auto-start the 10 s buffer and 20 s action timers</label>
      <label className="row"><input type="checkbox" checked={prefs.calm} onChange={(e) => setViewPrefs({ calm: e.target.checked })} /> Calm mode: switch off the looping signal animation (slow laptops)</label>
      <label className="row"><input type="checkbox" checked={prefs.follow} onChange={(e) => setViewPrefs({ follow: e.target.checked })} /> Camera follows the moving team</label>
      <div className="row">
        <button className="btn small" onClick={() => download('signal-party-log.csv', logToCsv(s.log))}>Download log (CSV)</button>
        <button className="btn small" onClick={() => void navigator.clipboard?.writeText(logToText(s.log))}>Copy log</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ modals on host

function OrthModal({ s, store }: { s: GameState; store: GameStore }) {
  const p = s.pending;
  if (p?.kind !== 'orth') return null;
  const target = s.teams.find((t) => t.id === p.targetId)!;
  const user = s.teams.find((t) => t.id === p.teamId)!;
  return (
    <div className="modal-backdrop">
      <div className="modal">
        <h2>{CARD_INFO.orth.label}!</h2>
        <p style={{ fontSize: 17, lineHeight: 1.5 }}>
          {tLabel(user)} is using <b>{CARD_INFO[p.card].label}</b> on {tLabel(target)} <b>{target.name}</b>, who holds <b style={{ color: 'var(--pink)' }}>{CARD_INFO.orth.label}</b>.
          Does {tLabel(target)} block it? (Both cards are spent.)
        </p>
        <div className="modal-actions">
          <button className="btn small" onClick={() => store.cancelPending()}>Cancel</button>
          <button className="btn" onClick={() => store.resolveOrth(false)}>Let it through</button>
          <button className="btn primary big" onClick={() => store.resolveOrth(true)}>BLOCK IT</button>
        </div>
      </div>
    </div>
  );
}

export function RevealOverlay({ s, store }: { s: GameState; store?: GameStore }) {
  const r = s.reveal;
  if (!r) return null;
  const t = s.teams.find((x) => x.id === r.teamId)!;
  const info = CARD_INFO[r.card];
  return (
    <div className={store ? 'modal-backdrop' : 'proj-overlay'}>
      <div className={store ? 'modal' : ''} style={store ? undefined : { textAlign: 'center' }}>
        <div className="reveal-wrap">
          <h2 style={{ color: t.color === '#f1f5f9' ? 'var(--ink)' : t.color }}>{tLabel(t)} {t.name} won a card!</h2>
          <div className={`reveal-card ${r.revealed ? 'flipped' : ''}`}>
            <div className="reveal-inner">
              <div className="face back">?</div>
              <div className="face front">
                <div className="cn">{info.label}</div>
                <div className="ct">{info.text}</div>
              </div>
            </div>
          </div>
          {store && (
            <div className="row">
              {!r.revealed ? (
                <button className="btn primary big" onClick={() => store.revealCard()}>REVEAL CARD</button>
              ) : (
                <button className="btn go big" onClick={() => store.dismissReveal()}>OK — CLOSE</button>
              )}
              {!r.revealed && <button className="btn ghost" onClick={() => store.dismissReveal()}>Skip reveal</button>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ main host screen

function BottomControls({ s, store, onEvent }: { s: GameState; store: GameStore; onEvent: () => void }) {
  const paused = !!s.timer.stage && !s.timer.running && s.timer.remainingMs > 0;
  return (
    <div className="sp-bottom-btns">
      <button className="sp-btn" disabled={!paused && !s.timer.running} onClick={() => (paused ? store.resume() : store.pause())}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">{paused ? <path d="M7 4v16l13-8Z" /> : <path d="M6 4h4v16H6zm8 0h4v16h-4z" />}</svg>
        {paused ? 'Resume' : 'Pause'}
      </button>
      <button className="sp-btn" onClick={onEvent}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3 6h9v2H3zm13 0h5v2h-5zm-3-2h2v6h-2zM3 16h4v2H3zm9 0h9v2h-9zm-3-2h2v6H9z" /></svg>
        Event controls
      </button>
      <button className="sp-btn red" onClick={() => window.confirm('End this game and go back to the lobby? Positions, cards and the log are cleared.') && store.reset()}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M5 3h2v18H5zm3 1h11l-2.5 4 2.5 4H8z" /></svg>
        End game
      </button>
    </div>
  );
}

export function Host() {
  const store = getHostStore();
  const s = useGame(store);
  const prefs = useViewPrefs();
  const link = useLink();
  const canvas = useRef<CanvasHandle>(null);
  const [ov, setOv] = useState<'card' | 'pos' | 'teams' | 'opts' | null>(null);
  const [tab, setTab] = useState<Tab>(s.phase === 'setup' ? 'lobby' : 'game');
  const theme = themeOf(prefs.style);

  useEffect(() => startLink(store), [store]);
  useEffect(() => {
    if (!s.message) return;
    const id = window.setTimeout(() => store.clearMessage(), 4500);
    return () => window.clearTimeout(id);
  }, [s.message, store]);
  useEffect(() => {
    if (!link.error) return;
    const id = window.setTimeout(() => clearLinkError(), 8000);
    return () => window.clearTimeout(id);
  }, [link.error]);

  let page: ReactNode = null;
  const showGame = tab === 'game' && s.phase !== 'setup';
  if (tab === 'lobby' || (tab === 'game' && s.phase === 'setup')) page = <Lobby s={s} store={store} onStarted={() => setTab('game')} />;
  else if (tab === 'teams') page = <TeamsPage s={s} store={store} />;
  else if (tab === 'questions') page = <QuestionsPage s={s} />;
  else if (tab === 'results') page = <ResultsPage s={s} />;

  let game: ReactNode = null;
  if (showGame) {
    const { board, layout } = renderWorld(s);
    const team = currentTeam(s);
    const targets = new Map<number, number>();
    if (s.pending?.kind === 'target') for (const t of targetInfo(s)) targets.set(t.team.id, t.dist);
    const nameplate =
      s.phase === 'playing' && team && team.status === 'active' && s.roundPhase !== 'ROUND_COMPLETE'
        ? { team, toGo: remainingOf(board, team), note: s.pending?.kind === 'route' ? 'CHOOSING A PATH' : s.pending?.kind === 'quick' ? 'QUICK QUESTION' : undefined }
        : null;
    game = (
      <div className="sp-game">
        <aside className="sp-left" aria-label="Teams">
          <Leaderboard s={s} />
        </aside>
        <div className="sp-stage">
          <BoardCanvas
            ref={canvas}
            mode="host"
            board={board}
            layout={layout}
            theme={theme}
            teams={s.teams}
            slots={maxSlots(coreOf(s))}
            qualifiers={s.qualifiers}
            currentTeamId={s.phase === 'playing' ? s.mover?.teamId : null}
            nameplate={nameplate}
            showCards
            boosterAmount={s.rules.boosterAmount}
            noiseBack={s.rules.noiseBack}
            targets={targets}
            onPickTeam={(id) => store.pickTarget(id)}
            routeChoice={s.pending?.kind === 'route' ? (r) => store.chooseRoute(r) : null}
            routeOptions={s.pending?.kind === 'route' ? s.pending.options : undefined}
            lastMove={s.lastMove}
            follow={prefs.follow}
            calm={prefs.calm}
          >
            {s.timer.stage && <div className="float-timer"><TimerHUD timer={s.timer} /></div>}
            {(s.message || link.error) && (
              <div className="toast" role="alert" onClick={() => { store.clearMessage(); clearLinkError(); }}>{s.message ?? link.error}</div>
            )}
          </BoardCanvas>
          <TurnBanner s={s} store={store} />
        </div>
        <aside className="sp-right" aria-label="Round controls">
          <div className="sp-right-scroll">
            <RoundCard s={s} />
            <CurrentTurnCard s={s} />
            <div className="sp-control"><ControlBody s={s} store={store} board={board} /></div>
            <PhoneCard s={s} />
            <HowItWorks />
          </div>
          <BottomControls s={s} store={store} onEvent={() => setOv('card')} />
        </aside>
      </div>
    );
  }

  return (
    <div className="sp-app">
      <TopNav s={s} store={store} tab={tab} setTab={setTab} />
      <main className="sp-main">{showGame ? game : page}</main>
      <TimerDriver store={store} />
      <OrthModal s={s} store={store} />
      <RevealOverlay s={s} store={store} />
      {ov && <OverridesModal s={s} store={store} initialTab={ov} onClose={() => setOv(null)} />}
    </div>
  );
}
