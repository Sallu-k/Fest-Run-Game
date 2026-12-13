// The leaderboard order used by the host screen, the projector and the phones: finished teams first
// (by finishing place), then the fewest spaces to go, then the most correct answers.

export interface SnapTeam {
  id: number; name: string; color: string; status: string; slot: number | null;
  toGo: number | null; correct: number; lastCorrect: number | null;
}

export function rankTeams<T extends { status: string; slot?: number | null; toGo: number | null; correct: number }>(teams: T[]): T[] {
  return [...teams].sort((a, b) => {
    const qa = a.status === 'qualified' ? (a.slot ?? 99) : 999;
    const qb = b.status === 'qualified' ? (b.slot ?? 99) : 999;
    if (qa !== qb) return qa - qb;
    if ((a.toGo ?? 0) !== (b.toGo ?? 0)) return (a.toGo ?? 0) - (b.toGo ?? 0);
    return b.correct - a.correct;
  });
}
