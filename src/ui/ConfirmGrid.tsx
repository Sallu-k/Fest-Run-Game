import { GameState, GameStore } from '../state/game';
import { TeamIcon } from './symbols';

/** RESULT_CONFIRM: one row per active team, a 0-6 picker. Phone scores arrive here on their own; the
 *  host can correct any. Nobody moves until the scores are confirmed (the banner's gold button). */
export function ConfirmGrid({ s, store }: { s: GameState; store: GameStore }) {
  const active = s.teams.filter((t) => t.status === 'active');
  return (
    <div className="panel">
      <h3>Correct answers</h3>
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>
        Out of 6. Phone scores fill in by themselves; tap a number to correct one. Nobody moves until you confirm.
      </p>
      <div className="confirm-grid">
        {active.map((t) => {
          const k = s.registeredMoves[t.id]?.correct;
          return (
            <div key={t.id} className={`confirm-row ${k == null ? 'todo' : ''}`}>
              <div className="who" style={{ ['--tc' as string]: t.color }}>
                <TeamIcon index={t.id - 1} size={26} />
                <b>{t.name}</b>
              </div>
              <div className="steppers" role="group" aria-label={`${t.name}: correct answers`}>
                {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                  <button key={n} className={`btn small ${k === n ? 'sel' : ''}`} aria-pressed={k === n} onClick={() => store.enterResult(t.id, n)}>{n}</button>
                ))}
              </div>
              <div className="result">{k == null ? <span className="muted">none yet (counts as 0)</span> : <b>{k}/6</b>}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
