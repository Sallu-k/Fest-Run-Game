// The rules (host's Rules dialog, projector before the game) and the event panel in the Lobby:
// event name, department theme and the host's own wording.

import { useState } from 'react';
import { CARD_EFFECT, SPECIAL_EFFECT, TERM_PACKS, Terms } from '../core/terms';
import { CARD_TYPES, CardType } from '../core/types';
import { getActiveBoard } from '../state/activeBoard';
import { setViewPrefs } from '../state/mapStore';
import { useTerms, useViewPrefs } from './hooks';

function rulesSteps(t: Terms, slots: number): string[] {
  return [
    'Each team answers 6 tech questions together on its team phone, in 30 seconds.',
    'Every correct answer is one step on the board. No dice.',
    'Teams move one at a time; the host moves your robot.',
    `Follow the path from the ${t.start} to the ${t.finish}. At a fork you choose which way to go.`,
    'Special spaces can help, hurt or give you a card.',
    `Use your cards wisely: ${CARD_TYPES.map((c) => t.cards[c].short).join(', ')}.`,
    `Reach the ${t.finish} before everyone else — the first ${slots} ${slots === 1 ? 'team wins' : 'teams qualify'}!`,
  ];
}

export function RulesList({ slots }: { slots?: number }) {
  const t = useTerms();
  const n = slots ?? getActiveBoard().rules.winnerSlots;
  return (
    <>
      <ol className="rules-list">
        {rulesSteps(t, n).map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ol>
      <div className="legend-list">
        <div><b style={{ color: '#a855f7' }}>{t.chance}</b> — {SPECIAL_EFFECT.chance}</div>
        <div><b style={{ color: '#ef4444' }}>{t.noise}</b> — {SPECIAL_EFFECT.noise}</div>
        <div><b style={{ color: '#16a34a' }}>{t.booster}</b> — {SPECIAL_EFFECT.booster}</div>
        {CARD_TYPES.map((c) => (
          <div key={c}><b style={{ color: 'var(--pink)' }}>{t.cards[c].label}</b> — {CARD_EFFECT[c]}</div>
        ))}
      </div>
    </>
  );
}

/** "Customise wording": every name in the active pack, editable. Blank = keep the pack's word. */
function WordingEditor() {
  const prefs = useViewPrefs();
  const t = useTerms();
  const custom = prefs.customTerms ?? {};
  const set = (patch: Partial<Terms>) => setViewPrefs({ customTerms: { ...custom, ...patch } });
  const setCard = (c: CardType, patch: Partial<Terms['cards'][CardType]>) =>
    set({ cards: { ...custom.cards, [c]: { ...custom.cards?.[c], ...patch } } as Terms['cards'] });
  const field = (label: string, key: 'gameTitle' | 'start' | 'finish' | 'chance' | 'noise' | 'booster' | 'rapidFire' | 'active' | 'firstLocked' | 'allLocked') => (
    <label className="word-field" key={key}>
      <span>{label}</span>
      <input className="input" placeholder={t[key]} value={(custom[key] as string | undefined) ?? ''} maxLength={24} onChange={(e) => set({ [key]: e.target.value.toUpperCase() })} />
    </label>
  );
  return (
    <div className="wording">
      <div className="word-grid">
        {field('Game title', 'gameTitle')}
        {field('Start', 'start')}
        {field('Finish', 'finish')}
        {field('Mystery space (win a card)', 'chance')}
        {field('Trap space (slip back)', 'noise')}
        {field('Boost space (jump ahead)', 'booster')}
        {field('Answer phase heading', 'rapidFire')}
        {field('Moving-team status', 'active')}
        {field('First team finishes', 'firstLocked')}
        {field('All winners found', 'allLocked')}
      </div>
      <div className="word-grid cards">
        {CARD_TYPES.map((c) => (
          <label className="word-field" key={c}>
            <span>Card — {CARD_EFFECT[c].replace(' One use.', '')}</span>
            <div className="row" style={{ gap: 6 }}>
              <input className="input" placeholder={t.cards[c].label} value={custom.cards?.[c]?.label ?? ''} maxLength={22} onChange={(e) => { const v = e.target.value.toUpperCase(); setCard(c, { label: v, short: v ? v.charAt(0) + v.slice(1).toLowerCase() : '' }); }} />
              <input className="input abbr" placeholder={t.cards[c].abbr} title="Short chip (3–4 letters)" value={custom.cards?.[c]?.abbr ?? ''} maxLength={4} onChange={(e) => setCard(c, { abbr: e.target.value.toUpperCase() })} />
            </div>
          </label>
        ))}
      </div>
      <button className="btn small" onClick={() => setViewPrefs({ customTerms: null })} disabled={!prefs.customTerms}>Reset to pack wording</button>
    </div>
  );
}

/** Lobby panel: the event's name and the department theme that renames the board (rules stay the same). */
export function EventPanel() {
  const prefs = useViewPrefs();
  const t = useTerms();
  const [wording, setWording] = useState(false);
  return (
    <section className="sp-panel" aria-labelledby="event-h">
      <h2 id="event-h" className="sp-panel-head">Your event</h2>
      <div className="sp-panel-body sp-stack">
        <label className="sp-field">
          Event name (optional)
          <input className="sp-input" placeholder="e.g. TECHNOVA 2026" value={prefs.eventName} maxLength={40} onChange={(e) => setViewPrefs({ eventName: e.target.value })} />
        </label>
        <label className="sp-field">
          Theme: renames the board, spaces and cards
          <select value={prefs.terms} onChange={(e) => setViewPrefs({ terms: e.target.value, customTerms: null })}>
            {TERM_PACKS.map((p) => (
              <option key={p.id} value={p.id}>{p.department} — {p.gameTitle}</option>
            ))}
          </select>
        </label>
        <div className="terms-preview">
          <span><b>{t.start}</b> → <b>{t.finish}</b></span>
          <span>Spaces: <i className="c-chance">{t.chance}</i> · <i className="c-noise">{t.noise}</i> · <i className="c-boost">{t.booster}</i></span>
          <span>Cards: {CARD_TYPES.map((c) => t.cards[c].label).join(' · ')}</span>
        </div>
        <button className="sp-btn" aria-expanded={wording} onClick={() => setWording((w) => !w)}>{wording ? 'Hide wording' : 'Change the wording…'}</button>
        {wording && <WordingEditor />}
      </div>
    </section>
  );
}

