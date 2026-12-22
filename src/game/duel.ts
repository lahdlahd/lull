/**
 * Replay duel: everyone plays the same recorded breathing (Joel, 15 Dec), so scores
 * compare directly. Blind = clicks that ignore the breath: 40 rounds at fixed gaps of
 * 3-7 s with different start times through the same engine (median 40, range 20-60).
 */
export interface DuelEntry { name: string; score: number; note: string }

export const DUEL: DuelEntry[] = [
    { name: 'Joel (made the game)', score: 82, note: 'his own recorded breath, 22 Dec' },
    { name: 'Sky', score: 56, note: 'first try, 22 Dec' },
    { name: 'Blind clicks', score: 40, note: 'clicks that ignore the breath (median of 40 rounds)' },
];
