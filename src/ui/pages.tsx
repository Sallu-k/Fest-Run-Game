// The host's other tabs. Lobby: team names, rounds, the map and the join code. Teams: each team's
// place, cards and phone. Questions: the question editor (it edits the server's questions.json).
// Results: the finishing order and every round's scores.

import { useEffect, useState } from 'react';
import { remainingOf } from '../core/engine';
import { presetForBoard } from '../data/mapPresets';
import { getActiveBoard } from '../state/activeBoard';
import { GameState, GameStore, TEAM_COLORS, defaultNames, getBoard } from '../state/game';
import { hostAction, hostGet, hostIsLocal, setHostKey, setJoinAddress, useLink } from '../net/link';
import { rankTeams } from '../phone/rank';
import { CardChips } from './HostDock';
import { download, logToCsv } from './Log';
import { MapPresetPicker } from './MapPresetPicker';
import { EventPanel } from './Setup';
import { HowItWorks, Qr } from './shell';
import { TeamIcon } from './symbols';

// ---------------------------------------------------------------- lobby

const MIN_ROUNDS = 3;
const MAX_ROUNDS = 8;

function JoinPanel({ total }: { total: number }) {
  const link = useLink();
  const [key, setKey] = useState('');
  if (link.mode === 'locked') {
    return (
      <section className="sp-panel" aria-labelledby="key-h">
        <h2 id="key-h" className="sp-panel-head">Host key</h2>
        <form className="sp-panel-body sp-stack" onSubmit={(e) => { e.preventDefault(); setHostKey(key); }}>
          <p>This server is online, so the host screen needs its host key (the HOST_KEY it was started with).</p>
          <input className="sp-input" type="password" autoComplete="current-password" value={key} onChange={(e) => setKey(e.target.value)} aria-label="Host key" />
          <button className="sp-btn gold" type="submit">Unlock</button>
        </form>
      </section>
    );
  }
  if (link.mode !== 'live' || !link.view || !link.joinUrl) {
    return (
      <section className="sp-panel" aria-labelledby="join-h">
        <h2 id="join-h" className="sp-panel-head">Team phones</h2>
        <div className="sp-panel-body sp-stack">
          <p>{link.mode === 'checking' ? 'Looking for the Signal Party server…' : 'Phones need the Signal Party server. On the event laptop, run “npm start” in the Signal Party folder, then open the address it prints.'}</p>
          <p className="sp-small">Without it you can still play: the host types each team’s score after every round.</p>
        </div>
      </section>
    );
  }
  const teams = link.view.teams.slice(0, total);
  return (
    <section className="sp-panel" aria-labelledby="join-h">
      <h2 id="join-h" className="sp-panel-head">Scan to play</h2>
      <div className="sp-panel-body sp-join big">
        <Qr text={link.joinUrl} size={210} />
        <div className="sp-stack">
          <p className="sp-lead">Join with your team phone</p>
          <p>Phones must be on the same wifi or hotspot as this laptop, then scan the code or type:</p>
          <p className="sp-url big">{link.joinUrl.replace(/^https?:\/\//, '')}</p>
          {hostIsLocal() && link.view.urls.length > 1 && (
            <label className="sp-field">
              Phones join through
              <select value={link.joinUrl.replace(/\/join$/, '')} onChange={(e) => setJoinAddress(e.target.value)}>
                {link.view.urls.map((u) => <option key={u} value={u}>{u.replace(/^https?:\/\//, '')}{u.includes('//192.168.137.') ? ' (this laptop’s hotspot)' : ''}</option>)}
              </select>
            </label>
          )}
          <p className="sp-chip">{teams.filter((t) => t.claimed).length} of {total} teams joined</p>
        </div>
      </div>
    </section>
  );
}

function TeamNames({ s, store }: { s: GameState; store: GameStore }) {
  const link = useLink();
  const { names, rounds } = s.setup;
  const n = names.length;
  const slots = Math.max(1, Math.min(s.setup.slots ?? getActiveBoard().rules.winnerSlots, n));
  const preset = presetForBoard(getActiveBoard().cfg);
  const setN = (k: number) => {
    const next = Math.max(1, Math.min(10, k));
    const cur = names.slice(0, next);
    while (cur.length < next) cur.push(defaultNames(next)[cur.length]);
    store.setSetup(cur, rounds, s.setup.slots);
  };
  const stepper = (label: string, value: number, set: (v: number) => void, min: number, max: number) => (
    <div className="sp-num">
      <span className="sp-label">{label}</span>
      <div className="sp-stepper">
        <button className="sp-btn" aria-label={`${label}: one fewer`} onClick={() => set(value - 1)} disabled={value <= min}>−</button>
        <b aria-live="polite">{value}</b>
        <button className="sp-btn" aria-label={`${label}: one more`} onClick={() => set(value + 1)} disabled={value >= max}>+</button>
      </div>
    </div>
  );
  return (
    <section className="sp-panel" aria-labelledby="names-h">
      <h2 id="names-h" className="sp-panel-head">Teams ({n})</h2>
      <div className="sp-panel-body sp-stack">
        <div className="sp-row">
          {stepper('Teams', n, setN, 1, 10)}
          {stepper('Rounds', rounds, (r) => store.setSetup(names, r, s.setup.slots), MIN_ROUNDS, MAX_ROUNDS)}
          {stepper('Winners', slots, (w) => store.setSetup(names, rounds, w), 1, n)}
        </div>
        {preset && rounds !== preset.rounds && (
          <p className="sp-small">This map is tuned for {preset.rounds} rounds. <button className="sp-link" onClick={() => store.setSetup(names, preset.rounds, s.setup.slots)}>Use {preset.rounds}</button></p>
        )}
        <ol className="sp-name-list">
          {names.map((nm, i) => {
            const phone = link.mode === 'live' ? link.view?.teams[i] : undefined;
            return (
              <li key={i} style={{ ['--tc' as string]: TEAM_COLORS[i] }}>
                <span className="sp-badge"><TeamIcon index={i} size={24} /></span>
                <input
                  className="sp-input"
                  value={nm}
                  maxLength={22}
                  aria-label={`Team ${i + 1} name`}
                  onChange={(e) => {
                    const next = [...names];
                    next[i] = e.target.value;
                    store.setSetup(next, rounds, s.setup.slots);
                  }}
                />
                {phone && <span className={`sp-chip small ${phone.claimed ? 'ok' : ''}`}>{phone.claimed ? 'Joined' : 'Waiting'}</span>}
              </li>
            );
          })}
        </ol>
        <p className="sp-small">Up to 10 teams, each sharing one phone. Teams pick their name on the phone, so name them before they join.</p>
      </div>
    </section>
  );
}

export function Lobby({ s, store, onStarted }: { s: GameState; store: GameStore; onStarted: () => void }) {
  const [, setBoardTick] = useState(0);
  if (s.phase !== 'setup') {
    return (
      <div className="sp-page">
        <div className="sp-page-grid">
          <JoinPanel total={s.teams.length} />
          <section className="sp-panel" aria-labelledby="run-h">
            <h2 id="run-h" className="sp-panel-head">Game in progress</h2>
            <div className="sp-panel-body sp-stack">
              <p>Round {Math.min(s.round, s.rounds)} of {s.rounds}. A team that lost its phone can scan the code again; release its old phone in the Teams tab first.</p>
              <button className="sp-btn gold big" onClick={onStarted}>Back to the game</button>
            </div>
          </section>
        </div>
      </div>
    );
  }
  return (
    <div className="sp-page">
      <h1 className="sp-title sp-page-title">Get ready to play!</h1>
      <div className="sp-page-grid">
        <TeamNames s={s} store={store} />
        <div className="sp-stack">
          <JoinPanel total={s.setup.names.length} />
          <div className="sp-start">
            <button
              className="sp-btn gold big"
              onClick={() => {
                const a = getActiveBoard();
                store.startGame(a.cfg, a.rules, a.layout);
                onStarted();
              }}
            >
              Start the game
            </button>
            <button className="sp-btn" onClick={() => window.open('#/projector', 'signalparty-projector', 'popup,width=1280,height=720')}>Open projector ↗</button>
          </div>
          <EventPanel />
          <MapPresetPicker
            current={presetForBoard(getActiveBoard().cfg)?.id}
            onApplied={(p, map) => {
              store.setSetup(s.setup.names, p.rounds, Math.min(map.rules.winnerSlots, s.setup.names.length));
              setBoardTick((t) => t + 1);
            }}
          />
          <HowItWorks />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- teams

export function TeamsPage({ s, store }: { s: GameState; store: GameStore }) {
  const link = useLink();
  const board = getBoard(s.boardCfg);
  const [msg, setMsg] = useState<string | null>(null);
  const teams = s.phase === 'setup'
    ? s.setup.names.map((name, i) => ({ id: i + 1, name, color: TEAM_COLORS[i], status: 'active' as const, node: '—', slot: undefined, totalCorrect: 0, cards: null }))
    : s.teams;
  const release = async (i: number, name: string) => {
    if (!window.confirm(`Release ${name}'s phone? The team then joins again from any phone.`)) return;
    const r = await hostAction('release-team', { teamId: `T${i}` });
    setMsg(r.ok ? `${name} can join again from a new phone.` : String(r.error));
  };
  return (
    <div className="sp-page">
      <section className="sp-panel" aria-labelledby="tt-h">
        <h2 id="tt-h" className="sp-panel-head">Teams</h2>
        <div className="sp-panel-body">
          {msg && <p className="sp-chip ok" role="status">{msg}</p>}
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr><th scope="col">Team</th><th scope="col">Place</th><th scope="col">To go</th><th scope="col">Correct</th><th scope="col">Cards</th><th scope="col">Phone</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {teams.map((t) => {
                  const phone = link.mode === 'live' ? link.view?.teams[t.id - 1] : undefined;
                  const real = s.phase !== 'setup' ? s.teams.find((x) => x.id === t.id) : undefined;
                  return (
                    <tr key={t.id} style={{ ['--tc' as string]: t.color }}>
                      <td>
                        <span className="sp-cell-team">
                          <span className="sp-badge"><TeamIcon index={t.id - 1} size={22} /></span>
                          {real ? (
                            <input className="sp-input" defaultValue={t.name} maxLength={22} aria-label={`Rename ${t.name}`} onBlur={(e) => store.renameTeam(t.id, e.target.value)} />
                          ) : (
                            <b>{t.name}</b>
                          )}
                        </span>
                      </td>
                      <td>{t.status === 'qualified' ? `Finished #${t.slot}` : t.status === 'out' ? 'Withdrawn' : real ? 'Racing' : 'Not started'}</td>
                      <td>{real && real.status === 'active' ? remainingOf(board, real) : '—'}</td>
                      <td>★ {t.totalCorrect}</td>
                      <td>{real ? <CardChips t={real} /> : '—'}</td>
                      <td>{!phone ? (link.mode === 'live' ? '—' : 'No server') : phone.connected ? 'Connected' : phone.claimed ? 'Joined' : 'Not joined'}</td>
                      <td>
                        <span className="sp-row">
                          {phone?.claimed && <button className="sp-btn small" onClick={() => void release(t.id, t.name)}>Release phone</button>}
                          {real && real.status === 'active' && (
                            <button className="sp-btn small red" onClick={() => window.confirm(`Withdraw ${t.name} from the game?`) && store.removeTeam(t.id)}>Withdraw</button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {s.phase === 'setup' && <p className="sp-small">Names are set in the Lobby before the game starts.</p>}
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- questions

interface QDoc { type: 'mcq' | 'text'; text: string; options?: string[]; answer: string | string[] | null; timerSeconds?: number }
interface Doc { rounds: { name: string; timerSeconds?: number; questions: QDoc[] }[]; specials: QDoc[] }

const blankQ = (): QDoc => ({ type: 'mcq', text: '', options: ['', '', '', ''], answer: 'A' });

function QuestionEditor({ q, onChange, onRemove, label }: { q: QDoc; onChange: (q: QDoc) => void; onRemove: () => void; label: string }) {
  const opts = q.options ?? [];
  const accepted = Array.isArray(q.answer) ? q.answer.join(', ') : q.answer ?? '';
  return (
    <li className="sp-qedit">
      <div className="sp-row">
        <b>{label}</b>
        <select
          value={q.type}
          aria-label={`${label} type`}
          onChange={(e) => onChange(e.target.value === 'mcq' ? { ...q, type: 'mcq', options: opts.length >= 2 ? opts : ['', '', '', ''], answer: 'A' } : { type: 'text', text: q.text, answer: [], timerSeconds: q.timerSeconds })}
        >
          <option value="mcq">Multiple choice</option>
          <option value="text">Typed answer</option>
        </select>
        <button className="sp-btn small red" onClick={onRemove}>Remove</button>
      </div>
      <textarea className="sp-input" rows={2} value={q.text} placeholder="Question text" aria-label={`${label} text`} onChange={(e) => onChange({ ...q, text: e.target.value })} />
      {q.type === 'mcq' ? (
        <div className="sp-opts-edit" role="radiogroup" aria-label={`${label} options; pick the right answer`}>
          {opts.map((o, i) => {
            const letter = 'ABCDEFGH'[i];
            return (
              <label key={i} className={q.answer === letter ? 'right' : ''}>
                <input type="radio" name={`${label}-ans`} checked={q.answer === letter} onChange={() => onChange({ ...q, answer: letter })} aria-label={`Option ${letter} is right`} />
                <span>{letter}</span>
                <input className="sp-input" value={o} placeholder={`Option ${letter}`} aria-label={`Option ${letter}`} onChange={(e) => onChange({ ...q, options: opts.map((x, k) => (k === i ? e.target.value : x)) })} />
              </label>
            );
          })}
          <div className="sp-row">
            <button className="sp-btn small" disabled={opts.length >= 8} onClick={() => onChange({ ...q, options: [...opts, ''] })}>+ Option</button>
            <button className="sp-btn small" disabled={opts.length <= 2} onClick={() => onChange({ ...q, options: opts.slice(0, -1), answer: q.answer === 'ABCDEFGH'[opts.length - 1] ? 'A' : q.answer })}>− Option</button>
          </div>
        </div>
      ) : (
        <label className="sp-field">
          Accepted answers, separated by commas (capitals and punctuation are ignored)
          <input className="sp-input" value={accepted} onChange={(e) => onChange({ ...q, answer: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
        </label>
      )}
    </li>
  );
}

export function QuestionsPage({ s }: { s: GameState }) {
  const link = useLink();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [round, setRound] = useState(0);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string[] } | null>(null);
  const [dirty, setDirty] = useState(false);
  const live = link.mode === 'live';
  useEffect(() => {
    if (!live || doc) return;
    void hostGet<{ doc: Doc }>('questions').then((r) => r && setDoc(r.doc));
  }, [live, doc]);
  if (!live) {
    return (
      <div className="sp-page">
        <section className="sp-panel" aria-labelledby="q-h">
          <h2 id="q-h" className="sp-panel-head">Questions</h2>
          <p className="sp-panel-body">The questions live with the Signal Party server (server/questions.json). Start it with “npm start” to edit them here.</p>
        </section>
      </div>
    );
  }
  if (!doc) return <div className="sp-page"><p className="sp-chip">Loading questions…</p></div>;
  const edit = (next: Doc) => {
    setDoc(next);
    setDirty(true);
    setStatus(null);
  };
  const r = doc.rounds[round];
  const save = async () => {
    const res = await hostAction('save-questions', { doc });
    if (!res.ok) return setStatus({ kind: 'err', text: [String(res.error)] });
    if (res.error) return setStatus({ kind: 'err', text: Array.isArray(res.error) ? res.error : [res.error] });
    setDirty(false);
    setStatus({ kind: 'ok', text: ['Saved. New rounds use these questions.', ...((res as { warnings?: string[] }).warnings ?? [])] });
  };
  const running = s.phase === 'playing' && (s.roundPhase === 'RAPID_FIRE' || s.roundPhase === 'ANSWER_BUFFER');
  return (
    <div className="sp-page">
      <div className="sp-q-layout">
        <section className="sp-panel" aria-labelledby="sets-h">
          <h2 id="sets-h" className="sp-panel-head">Question sets</h2>
          <div className="sp-panel-body sp-stack">
            <p className="sp-small">Game round 1 uses set 1, round 2 uses set 2, and so on. With fewer sets than rounds, they repeat.</p>
            <ul className="sp-set-list">
              {doc.rounds.map((x, i) => (
                <li key={i}>
                  <button className={`sp-btn ${i === round ? 'purple' : ''}`} aria-current={i === round} onClick={() => setRound(i)}>{x.name || `Set ${i + 1}`} · {x.questions.length}</button>
                </li>
              ))}
            </ul>
            <button className="sp-btn" onClick={() => { edit({ ...doc, rounds: [...doc.rounds, { name: `Round ${doc.rounds.length + 1}`, questions: Array.from({ length: 6 }, blankQ) }] }); setRound(doc.rounds.length); }}>+ Add a set</button>
            <div className="sp-save">
              <button className="sp-btn gold big" disabled={!dirty || running} onClick={() => void save()}>{running ? 'Save after this round' : dirty ? 'Save questions' : 'Saved'}</button>
              {status && (
                <ul className={`sp-status ${status.kind}`} role={status.kind === 'err' ? 'alert' : 'status'}>
                  {status.text.map((t) => <li key={t}>{t}</li>)}
                </ul>
              )}
            </div>
          </div>
        </section>
        <section className="sp-panel" aria-labelledby="set-h">
          <h2 id="set-h" className="sp-panel-head">{r ? r.name || `Set ${round + 1}` : 'No set'}</h2>
          {r && (
            <div className="sp-panel-body sp-stack">
              <div className="sp-row">
                <label className="sp-field grow">Set name<input className="sp-input" value={r.name} onChange={(e) => edit({ ...doc, rounds: doc.rounds.map((x, i) => (i === round ? { ...x, name: e.target.value } : x)) })} /></label>
                <button className="sp-btn small red" disabled={doc.rounds.length <= 1} onClick={() => { if (window.confirm('Delete this whole question set?')) { edit({ ...doc, rounds: doc.rounds.filter((_, i) => i !== round) }); setRound(0); } }}>Delete set</button>
              </div>
              <p className="sp-small">The game uses 6 questions a round and gives teams 30 seconds.</p>
              <ol className="sp-qlist">
                {r.questions.map((q, qi) => (
                  <QuestionEditor
                    key={qi}
                    label={`Question ${qi + 1}`}
                    q={q}
                    onChange={(nq) => edit({ ...doc, rounds: doc.rounds.map((x, i) => (i === round ? { ...x, questions: x.questions.map((y, k) => (k === qi ? nq : y)) } : x)) })}
                    onRemove={() => edit({ ...doc, rounds: doc.rounds.map((x, i) => (i === round ? { ...x, questions: x.questions.filter((_, k) => k !== qi) } : x)) })}
                  />
                ))}
              </ol>
              <button className="sp-btn" onClick={() => edit({ ...doc, rounds: doc.rounds.map((x, i) => (i === round ? { ...x, questions: [...x.questions, blankQ()] } : x)) })}>+ Add a question</button>
            </div>
          )}
        </section>
        <section className="sp-panel" aria-labelledby="quick-h">
          <h2 id="quick-h" className="sp-panel-head">Quick questions ({doc.specials.length})</h2>
          <div className="sp-panel-body sp-stack">
            <p className="sp-small">Sent to one team’s phone when it lands on a Chance or Noise space, in this order.</p>
            <ol className="sp-qlist">
              {doc.specials.map((q, qi) => (
                <QuestionEditor
                  key={qi}
                  label={`Quick ${qi + 1}`}
                  q={q}
                  onChange={(nq) => edit({ ...doc, specials: doc.specials.map((y, k) => (k === qi ? { ...nq, timerSeconds: y.timerSeconds } : y)) })}
                  onRemove={() => edit({ ...doc, specials: doc.specials.filter((_, k) => k !== qi) })}
                />
              ))}
            </ol>
            <button className="sp-btn" onClick={() => edit({ ...doc, specials: [...doc.specials, { ...blankQ(), timerSeconds: 15 }] })}>+ Add a quick question</button>
          </div>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- results

export function ResultsPage({ s }: { s: GameState }) {
  if (s.phase === 'setup') {
    return (
      <div className="sp-page">
        <section className="sp-panel" aria-labelledby="res-h">
          <h2 id="res-h" className="sp-panel-head">Results</h2>
          <p className="sp-panel-body">Results appear here once the game starts.</p>
        </section>
      </div>
    );
  }
  const board = getBoard(s.boardCfg);
  const rows = rankTeams(s.teams.map((t) => ({ t, status: t.status, slot: t.slot ?? null, toGo: t.status === 'active' ? remainingOf(board, t) : 0, correct: t.totalCorrect })));
  const podium = s.qualifiers.map((id) => s.teams.find((t) => t.id === id)!).filter(Boolean);
  return (
    <div className="sp-page">
      {podium.length > 0 && (
        <section className="sp-podium" aria-labelledby="pod-h">
          <h1 id="pod-h" className="sp-title sp-page-title">{s.phase === 'finished' ? 'Winners!' : 'Finished so far'}</h1>
          <ol>
            {podium.map((t, i) => (
              <li key={t.id} style={{ ['--tc' as string]: t.color }}>
                <span className="sp-place">#{i + 1}</span>
                <span className="sp-badge xl"><TeamIcon index={t.id - 1} size={40} /></span>
                <b>{t.name}</b>
              </li>
            ))}
          </ol>
        </section>
      )}
      <section className="sp-panel" aria-labelledby="tab-h">
        <h2 id="tab-h" className="sp-panel-head">Standings</h2>
        <div className="sp-panel-body">
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th scope="col">#</th><th scope="col">Team</th><th scope="col">Place</th>
                  {Array.from({ length: s.rounds }, (_, i) => <th key={i} scope="col">R{i + 1}</th>)}
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ t, toGo }, i) => (
                  <tr key={t.id} style={{ ['--tc' as string]: t.color }}>
                    <td>{i + 1}</td>
                    <td><span className="sp-cell-team"><span className="sp-badge"><TeamIcon index={t.id - 1} size={22} /></span><b>{t.name}</b></span></td>
                    <td>{t.status === 'qualified' ? `Finished #${t.slot}` : t.status === 'out' ? 'Withdrawn' : `${toGo} to go`}</td>
                    {Array.from({ length: s.rounds }, (_, r) => <td key={r}>{t.correctByRound[r] ?? '—'}</td>)}
                    <td><b>★ {t.totalCorrect}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="sp-row" style={{ marginTop: 12 }}>
            <button className="sp-btn" onClick={() => download('signal-party-log.csv', logToCsv(s.log))}>Download the game log (CSV)</button>
          </div>
        </div>
      </section>
    </div>
  );
}
