import { useMemo } from 'react';
import { fallbackRanking, maxSlots } from '../core/engine';
import { Board, CARD_INFO, CARD_TYPES, Team } from '../core/types';
import { getTerms } from '../core/terms';
import { GameState, GameStore, coreOf } from '../state/game';
import { ConfirmGrid } from './ConfirmGrid';
import { MovementPanel } from './MovementPanel';
import { MovementSummaryPanel } from './MovementSummaryPanel';
import { RoundSummaryPanel } from './RoundSummaryPanel';
import { TeamIcon } from './symbols';

export function CardChips({ t }: { t: Team }) {
  return (
    <span className="row" style={{ gap: 3 }}>
      {CARD_TYPES.map((c, i) => {
        const st = t.cards[i];
        return (
          <span key={c} className={`card-chip ${st === 1 ? 'held' : st === 2 ? 'used' : 'none'}`} title={`${CARD_INFO[c].label}: ${st === 1 ? 'held' : st === 2 ? 'used' : 'not owned'}`}>
            {CARD_INFO[c].abbr}
          </span>
        );
      })}
    </span>
  );
}

// ------------------------------------------------------------------ answer phases (RAPID_FIRE / ANSWER_BUFFER)

function RoundReadyPanel({ s }: { s: GameState }) {
  return (
    <div className="panel">
      <h3>Moving order this round</h3>
      <ol className="order-list">
        {s.movementOrder.map((id) => {
          const t = s.teams.find((x) => x.id === id);
          return t ? <li key={id}><TeamIcon index={id - 1} size={20} /> {t.name}</li> : null;
        })}
      </ol>
      <p className="muted">The order turns by two places every round. Press “Start round” when the room is ready.</p>
    </div>
  );
}

function AnswerPhasePanel({ s, store }: { s: GameState; store: GameStore }) {
  const rapid = s.roundPhase === 'RAPID_FIRE';
  const canSkip = !!s.timer.stage && (s.timer.running || s.timer.remainingMs > 0);
  return (
    <div className="panel">
      <h3>{rapid ? 'Teams are answering' : 'Answers closing'}</h3>
      <p className="muted" style={{ marginTop: 0 }}>
        {rapid ? 'Every team answers the same 6 questions on its phone. Answers lock at 0:00.' : 'Last answers arrive. Then the scores open for checking.'}
      </p>
      <div className="row">
        <button className="btn small" disabled={!canSkip} onClick={() => store.timerElapsed()}>⏭ End the timer now</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ control body

/** The host's controls for the current step, shown in the right column of the game screen. The one
 *  main next step is also the gold button in the turn banner; this panel holds the details. */
export function ControlBody({ s, store, board }: { s: GameState; store: GameStore; board: Board }) {
  if (s.phase === 'fallback') return <FallbackPanel s={s} store={store} />;
  if (s.phase === 'finished' || s.roundPhase === 'GAME_COMPLETE') return <FinishedPanel s={s} store={store} />;
  switch (s.roundPhase) {
    case 'ROUND_READY':
      return <RoundReadyPanel s={s} />;
    case 'RAPID_FIRE':
    case 'ANSWER_BUFFER':
      return <AnswerPhasePanel s={s} store={store} />;
    case 'RESULT_CONFIRM':
      return <ConfirmGrid s={s} store={store} />;
    case 'MOVEMENT_READY':
      return <MovementSummaryPanel s={s} store={store} board={board} />;
    case 'ROUND_COMPLETE':
      return <RoundSummaryPanel s={s} store={store} board={board} />;
    default:
      // TEAM_MOVING / PATH_DECISION / SPECIAL_RESOLUTION / CARD_DECISION / TEAM_TURN_COMPLETE
      return <MovementPanel s={s} store={store} board={board} />;
  }
}

// ------------------------------------------------------------------ fallback + finished + teams

function FallbackPanel({ s, store }: { s: GameState; store: GameStore }) {
  const core = coreOf(s);
  const ranking = fallbackRanking(core, s.rounds);
  const need = maxSlots(core) - s.qualifiers.length;
  const tie = useMemo(() => {
    let slots = need;
    let i = 0;
    while (slots > 0 && i < ranking.length) {
      let j = i + 1;
      while (j < ranking.length && ranking[j].remaining === ranking[i].remaining && ranking[j].finalRoundCorrect === ranking[i].finalRoundCorrect) j++;
      if (j - i <= slots) {
        slots -= j - i;
        i = j;
      } else return { rows: ranking.slice(i, j), slots };
    }
    return null;
  }, [ranking, need]);
  return (
    <div className="panel">
      <h3>FALLBACK RANKING — {need} slot{need === 1 ? '' : 's'} left</h3>
      <p className="muted" style={{ marginTop: 0, fontSize: 12.5 }}>Furthest along wins → then most correct answers in the final round → then a sudden-death question.</p>
      <table className="tbl">
        <thead><tr><th>#</th><th>Team</th><th className="num">To go</th><th className="num">Final rd</th></tr></thead>
        <tbody>
          {ranking.map((r, i) => (
            <tr key={r.team.id} className={i < need ? 'cur' : ''}>
              <td>{i + 1}</td>
              <td><TeamIcon index={r.team.id - 1} size={16} /> T{r.team.id} {r.team.name}</td>
              <td className="num">{r.remaining}</td>
              <td className="num">{r.finalRoundCorrect}/6</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ marginTop: 10 }}><button className="btn primary" onClick={() => store.applyFallback()}>Apply ranking</button></div>
      {tie && (
        <div className="prompt" style={{ marginTop: 10 }}>
          <b>TIE — sudden-death question</b>
          <div className="muted" style={{ margin: '4px 0 8px' }}>{tie.slots} slot(s) for these {tie.rows.length} tied teams. Ask a sudden-death question and click the winner:</div>
          <div className="target-list">
            {tie.rows.map((r) => (
              <button key={r.team.id} className="target-row" onClick={() => store.suddenDeathWinner(r.team.id)}>
                <TeamIcon index={r.team.id - 1} size={24} /> <b>T{r.team.id}</b> {r.team.name} <span className="muted">wins</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FinishedPanel({ s, store }: { s: GameState; store: GameStore }) {
  return (
    <div className="panel" style={{ borderColor: 'var(--ok)' }}>
      <h3 style={{ color: 'var(--ok)' }}>{getTerms().allLocked} — QUALIFIED TEAMS</h3>
      <div className="target-list" style={{ gap: 6 }}>
        {s.qualifiers.map((id, i) => {
          const t = s.teams.find((x) => x.id === id)!;
          return (
            <div key={id} className="row" style={{ fontFamily: 'var(--head)', fontWeight: 800, fontSize: 17 }}>
              <span style={{ color: 'var(--warn)', width: 34 }}>#{i + 1}</span>
              <TeamIcon index={id - 1} size={26} /> T{id} {t.name}
            </div>
          );
        })}
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn" onClick={() => store.undo()} disabled={!store.canUndo()}>↩ Undo last action</button>
        <button className="btn danger" onClick={() => window.confirm('Start a new game? This clears the current one.') && store.reset()}>New game</button>
      </div>
    </div>
  );
}
