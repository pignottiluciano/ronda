// The cat and the bomb on the speaker card: which pose goes with how much of the time is used. Shares, not seconds, so 1 and 60 minutes feel alike.
import { LATE_SHARE } from './turns.ts';

export type CatStage = 'wait' | 'calm' | 'doubt' | 'nervous' | 'panic' | 'burnt';

export interface CatMoment {
  /** Identifies one person's turn in one day. */
  turn: string;
  spokenMs: number;
  budgetMs: number;
  running: boolean;
}

export function catStage(spokenMs: number, budgetMs: number): CatStage {
  if (spokenMs <= 0) return 'wait';
  if (spokenMs > budgetMs) return 'burnt';
  const used = spokenMs / budgetMs;
  return used >= LATE_SHARE ? 'panic' : used >= 0.6 ? 'nervous' : used >= 0.4 ? 'doubt' : 'calm';
}

/** The bomb goes off only when the same running turn is seen crossing the limit: a reload, an undo or changing windows finds the cat already burnt. */
export function bombGoesOff(before: CatMoment | null, now: CatMoment): boolean {
  return before !== null && before.turn === now.turn && now.running && before.spokenMs <= before.budgetMs && now.spokenMs > now.budgetMs;
}
