/** A few totals for one battle, shown when it ends. */
export interface BattleStats {
  /** Frames of fighting (intro excluded, hitstop included). */
  frames: number;
  /** Longest party combo: most hits, and most damage in one combo. */
  maxHits: number;
  maxDmg: number;
}

export const emptyStats = (): BattleStats => ({ frames: 0, maxHits: 0, maxDmg: 0 });

/** m:ss for a frame count. */
export const clock = (frames: number): string => {
  const s = Math.floor(frames / 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
