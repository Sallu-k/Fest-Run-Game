// The team phone: one phone per team, shared by its players. It joins by picking the team's name,
// answers each round's questions together, and between rounds follows the board's standings.
// Answers are saved on the phone and on the server as they are picked, so a refresh or a dropped
// wifi connection never loses them; at 0:00 the phone submits whatever is picked.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TeamIcon } from '../ui/symbols';
import { rankTeams, type SnapTeam } from './rank';

interface PubTeam { id: string; name: string; color: string | null; claimed: boolean }
interface Question { id: string; type: 'mcq' | 'text'; text: string; options?: string[] }
interface GameSnap {
  phase: string; round: number; rounds: number; roundPhase: string | null; moverId: number | null;
  timer: { stage: string; endsAt: number | null } | null; qualifiers: number[]; teams: SnapTeam[];
}
interface TeamState {
  serverNow: number;
  team: string;
  round: { runId: number; name: string; phase: 'running' | 'closing' | 'locked'; endsAt: number; durationMs: number; questions: Question[] } | null;
  submission: { answers: Record<string, string>; elapsedMs: number; source: string } | null;
  draft: Record<string, string> | null;
  special: { id: string; phase: string; endsAt: number; durationMs: number; question: Question } | null;
  result: { score: number; total: number; marks: (boolean | null)[] } | null;
  lastSpecial: { id: string; status: string; correct: boolean | null } | null;
  game: GameSnap | null;
}
interface Session { teamId: string; token: string }

const SESSION_LS = 'signalparty.phone.session';
const LETTERS = 'ABCDEFGH';

function loadSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_LS) ?? 'null') as Session | null;
    return s && s.teamId && s.token ? s : null;
  } catch {
    return null;
  }
}

async function call<T>(method: string, url: string, body?: object, session?: Session | null): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (session) {
    headers['x-team'] = session.teamId;
    headers['x-token'] = session.token;
  }
  try {
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: 'No connection to the game. Check the wifi or hotspot.' } as T & { error?: string } };
  }
}

const teamIndex = (id: string) => Math.max(0, Number(id.replace(/\D/g, '')) - 1);

function useClock(offset: number, ms = 250) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now() + offset), ms);
    return () => window.clearInterval(t);
  }, [offset, ms]);
  return now;
}

function Logo() {
  return (
    <div className="ph-logo" aria-label="Signal Party">
      <span aria-hidden="true">SIGNAL</span>
      <span aria-hidden="true">PARTY</span>
    </div>
  );
}

// ---------------------------------------------------------------- join

function Join({ onJoined }: { onJoined: (s: Session) => void }) {
  const [teams, setTeams] = useState<PubTeam[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const r = await call<{ teams: PubTeam[] }>('GET', 'api/teams');
      if (!alive) return;
      if (r.ok) {
        setTeams(r.data.teams);
        setErr(null);
      } else setErr(r.data.error ?? 'Cannot reach the game.');
    };
    void load();
    const t = window.setInterval(() => void load(), 2500);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);
  const pick = async (t: PubTeam) => {
    setBusy(t.id);
    const r = await call<Session>('POST', 'api/login', { teamId: t.id });
    setBusy(null);
    if (!r.ok) return setErr(r.data.error ?? 'Could not join.');
    const s = { teamId: r.data.teamId, token: r.data.token };
    localStorage.setItem(SESSION_LS, JSON.stringify(s));
    onJoined(s);
  };
  return (
    <main className="ph-page">
      <Logo />
      <section className="ph-panel" aria-labelledby="pick-h">
        <h1 id="pick-h" className="ph-panel-head">Pick your team</h1>
        <div className="ph-panel-body">
          <p className="ph-note">One phone per team. Answer together on this phone.</p>
          {err && <p className="ph-error" role="alert">{err}</p>}
          {!teams && !err && <p className="ph-note">Connecting…</p>}
          <ul className="ph-team-list">
            {teams?.map((t) => (
              <li key={t.id}>
                <button className="ph-team-pick" disabled={t.claimed || busy !== null} onClick={() => void pick(t)} style={{ ['--tc' as string]: t.color ?? '#7c6cf0' }}>
                  <span className="ph-badge"><TeamIcon index={teamIndex(t.id)} size={26} /></span>
                  <span className="ph-team-name">{t.name}</span>
                  <span className="ph-team-tag">{t.claimed ? 'Joined' : busy === t.id ? 'Joining…' : 'Join'}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="ph-note small">Is your team already joined on another phone? Ask the host to release it.</p>
        </div>
      </section>
    </main>
  );
}

// ---------------------------------------------------------------- questions

function AnswerInput({ q, value, onChange, disabled }: { q: Question; value: string; onChange: (v: string) => void; disabled: boolean }) {
  if (q.type === 'mcq') {
    return (
      <div className="ph-opts" role="radiogroup" aria-label={q.text}>
        {q.options!.map((o, i) => {
          const l = LETTERS[i];
          const on = value === l;
          return (
            <button key={l} role="radio" aria-checked={on} className={`ph-opt ${on ? 'on' : ''}`} disabled={disabled} onClick={() => onChange(on ? '' : l)}>
              <span className="ph-letter">{l}</span>
              <span>{o}</span>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <input
      className="ph-input"
      value={value}
      disabled={disabled}
      maxLength={200}
      placeholder="Type your answer"
      aria-label={q.text}
      autoComplete="off"
      autoCapitalize="off"
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Countdown({ endsAt, durationMs, now }: { endsAt: number; durationMs: number; now: number }) {
  const left = Math.max(0, endsAt - now);
  const sec = Math.ceil(left / 1000);
  return (
    <div className={`ph-clock ${sec <= 5 ? 'hot' : ''}`} role="timer">
      <span>{`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`}</span>
      <i style={{ width: `${(left / Math.max(1, durationMs)) * 100}%` }} />
    </div>
  );
}

function RoundForm({ st, session, now, onDone }: { st: TeamState; session: Session; now: number; onDone: () => void }) {
  const r = st.round!;
  const key = `signalparty.phone.answers.${r.runId}`;
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    try {
      return { ...(st.draft ?? {}), ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, string>) };
    } catch {
      return st.draft ?? {};
    }
  });
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sentAuto = useRef(false);
  const answered = r.questions.filter((q) => (answers[q.id] ?? '').trim()).length;

  // Saved on the phone at once and on the server shortly after, so a lost phone or refresh loses nothing.
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(answers));
    const t = window.setTimeout(() => void call('PUT', 'api/team/draft', { runId: r.runId, answers }, session), 400);
    return () => window.clearTimeout(t);
  }, [answers, key, r.runId, session]);

  const submit = useCallback(
    async (auto: boolean) => {
      setSending(true);
      const res = await call('POST', 'api/team/submit', { runId: r.runId, answers, auto }, session);
      setSending(false);
      if (res.ok) onDone();
      else setErr(res.data.error ?? 'Could not send.');
    },
    [answers, r.runId, session, onDone],
  );

  useEffect(() => {
    if (now >= r.endsAt && !sentAuto.current) {
      sentAuto.current = true;
      void submit(true);
    }
  }, [now, r.endsAt, submit]);

  const timeUp = now >= r.endsAt;
  return (
    <>
      <div className="ph-round-head">
        <div>
          <b>{r.name}</b>
          <small>{answered} of {r.questions.length} answered</small>
        </div>
        <Countdown endsAt={r.endsAt} durationMs={r.durationMs} now={now} />
      </div>
      <ol className="ph-questions">
        {r.questions.map((q, i) => (
          <li key={q.id} className={`ph-q ${(answers[q.id] ?? '').trim() ? 'done' : ''}`}>
            <p className="ph-q-text"><span className="ph-q-num">{i + 1}</span>{q.text}</p>
            <AnswerInput q={q} value={answers[q.id] ?? ''} disabled={timeUp || sending} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
          </li>
        ))}
      </ol>
      <div className="ph-foot">
        {err && <p className="ph-error" role="alert">{err}</p>}
        <button className="ph-btn gold big" disabled={sending || timeUp} onClick={() => void submit(false)}>
          {timeUp ? 'Time is up: sending…' : answered < r.questions.length ? `Submit (${r.questions.length - answered} unanswered)` : 'Submit answers'}
        </button>
      </div>
    </>
  );
}

function QuickQuestion({ st, session, now }: { st: TeamState; session: Session; now: number }) {
  const sp = st.special!;
  const [value, setValue] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    setSent(true);
    const r = await call('POST', 'api/team/special-answer', { specialId: sp.id, answer: value }, session);
    if (!r.ok) {
      setErr(r.data.error ?? 'Could not send.');
      setSent(false);
    }
  };
  const timeUp = now >= sp.endsAt;
  return (
    <section className="ph-panel quick" aria-labelledby="quick-h">
      <h2 id="quick-h" className="ph-panel-head">Quick question!</h2>
      <div className="ph-panel-body">
        <Countdown endsAt={sp.endsAt} durationMs={sp.durationMs} now={now} />
        <p className="ph-q-text big">{sp.question.text}</p>
        <AnswerInput q={sp.question} value={value} disabled={sent || timeUp} onChange={setValue} />
        {err && <p className="ph-error" role="alert">{err}</p>}
        <button className="ph-btn gold big" disabled={sent || timeUp || !value.trim()} onClick={() => void send()}>
          {sent ? 'Sent: watch the big screen' : timeUp ? 'Time is up' : 'Send answer'}
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- between rounds

function Standings({ g, me }: { g: GameSnap; me: number }) {
  const rows = useMemo(() => rankTeams(g.teams), [g.teams]);
  return (
    <section className="ph-panel" aria-labelledby="teams-h">
      <h2 id="teams-h" className="ph-panel-head">Teams ({g.teams.length})</h2>
      <ol className="ph-board">
        {rows.map((t, i) => (
          <li key={t.id} className={t.id === me ? 'me' : ''}>
            <span className="ph-rank">{i + 1}</span>
            <span className="ph-badge" style={{ ['--tc' as string]: t.color }}><TeamIcon index={t.id - 1} size={20} /></span>
            <span className="ph-team-name">{t.name}</span>
            <span className="ph-stat">
              {t.status === 'qualified' ? `Finished #${t.slot}` : t.toGo != null ? `${t.toGo} to go` : ''}
              <small>★ {t.correct}</small>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function StatusCard({ st, me, mine }: { st: TeamState; me: number; mine: SnapTeam | undefined }) {
  const g = st.game;
  const r = st.round;
  let title = 'Waiting for the host';
  let text = 'Keep this page open. Questions appear here when the round starts.';
  let showMarks = false;
  if (!g || g.phase === 'setup') {
    title = "You're in!";
    text = 'The game starts soon. Keep this page open.';
  } else if (g.phase === 'finished' || g.roundPhase === 'GAME_COMPLETE') {
    title = 'Game over';
    text = mine?.status === 'qualified' ? `Your team finished #${mine.slot}. Well played!` : 'Thanks for playing! See the big screen for the winners.';
  } else if (r && r.phase !== 'locked' && st.submission) {
    title = 'Answers in!';
    text = 'Waiting for the other teams to finish.';
  } else if (st.result && (g.roundPhase === 'ANSWER_BUFFER' || g.roundPhase === 'RESULT_CONFIRM' || g.roundPhase === 'MOVEMENT_READY')) {
    title = `${st.result.score} of ${st.result.total} right`;
    text = st.result.score ? `Your team moves ${st.result.score} space${st.result.score === 1 ? '' : 's'} this round.` : 'No moves this round. Next round!';
    showMarks = true;
  } else if (g.moverId === me) {
    title = "It's your turn!";
    text = 'Watch the big screen: your team is moving now.';
  } else if (g.moverId != null) {
    const t = g.teams.find((x) => x.id === g.moverId);
    title = `${t?.name ?? 'Another team'} is moving`;
    text = 'Your team moves in this round’s order.';
  }
  return (
    <section className="ph-panel status" aria-live="polite">
      <div className="ph-panel-body">
        <p className="ph-status-title">{title}</p>
        <p className="ph-note">{text}</p>
        {showMarks && st.result && (
          <ol className="ph-marks" aria-label="Your answers, right or wrong">
            {st.result.marks.map((m, i) => (
              <li key={i} className={m === true ? 'ok' : m === false ? 'no' : ''}>
                <span className="sr-only">Question {i + 1}: {m === true ? 'right' : m === false ? 'wrong' : 'marked by the host'}</span>
                <span aria-hidden="true">{i + 1}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="ph-panel" aria-labelledby="how-h">
      <h2 id="how-h" className="ph-panel-head small">How it works</h2>
      <ol className="ph-how">
        <li><b aria-hidden="true">?</b>Answer tech questions together</li>
        <li><b aria-hidden="true">✓</b>Each correct answer = 1 step</li>
        <li><b aria-hidden="true">⚑</b>Move ahead on the board</li>
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------- app

export function PhoneApp() {
  const [session, setSession] = useState<Session | null>(loadSession);
  const [st, setSt] = useState<TeamState | null>(null);
  const [offset, setOffset] = useState(0);
  const [online, setOnline] = useState(true);
  const [bump, setBump] = useState(0);
  const now = useClock(offset);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    const load = async () => {
      const t0 = Date.now();
      const r = await call<TeamState>('GET', 'api/team/state', undefined, session);
      if (!alive) return;
      if (r.status === 401) {
        localStorage.removeItem(SESSION_LS);
        setSession(null);
        return;
      }
      setOnline(r.ok);
      if (r.ok) {
        // Half the round trip is the best guess for the server's clock, so every countdown agrees.
        setOffset(r.data.serverNow - (t0 + Date.now()) / 2);
        setSt(r.data);
      }
    };
    void load();
    const t = window.setInterval(() => void load(), 1000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [session, bump]);

  if (!session) return <Join onJoined={setSession} />;
  const me = teamIndex(session.teamId) + 1;
  const g = st?.game ?? null;
  const mine = g?.teams.find((t) => t.id === me);
  const answering = !!st?.round && st.round.phase !== 'locked' && !st.submission;

  return (
    <main className="ph-page" style={{ ['--tc' as string]: mine?.color ?? '#7c6cf0' }}>
      <header className="ph-top">
        <span className="ph-badge big"><TeamIcon index={me - 1} size={30} /></span>
        <div className="ph-top-name">
          <b>{mine?.name ?? session.teamId}</b>
          <small>{g && g.phase !== 'setup' ? `Round ${g.round} / ${g.rounds}` : 'Signal Party'}</small>
        </div>
        <span className={`ph-live ${online ? '' : 'off'}`}>{online ? 'Live' : 'Reconnecting'}</span>
      </header>
      {!st && <p className="ph-note center">Connecting…</p>}
      {st?.special && <QuickQuestion key={st.special.id} st={st} session={session} now={now} />}
      {st && !st.special && answering && <RoundForm key={st.round!.runId} st={st} session={session} now={now} onDone={() => setBump((b) => b + 1)} />}
      {st && !st.special && !answering && (
        <>
          <StatusCard st={st} me={me} mine={mine} />
          {g && g.teams.length > 0 && <Standings g={g} me={me} />}
          <HowItWorks />
        </>
      )}
    </main>
  );
}
