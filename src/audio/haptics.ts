/** Which of a step's events are worth feeling. */
import { Ev, type GameEvent } from '../sim/events';

export function vibration(events: readonly GameEvent[], length: number): number | number[] | null {
  let best: number | number[] | null = null;
  for (let i = 0; i < length; i++) {
    const e = events[i]!;
    if (e.type === Ev.Lose) return 120;
    if (e.type === Ev.Win) return [40, 40, 40, 40, 80];
    if (e.type === Ev.BossGone) return [60, 40, 60, 40, 140];
    if (e.type === Ev.Avalanche || e.type === Ev.BossStrike || e.type === Ev.BossRage) best = [40, 30, 70];
    else if ((e.type === Ev.Blast && e.a >= 3) || e.type === Ev.Merge) best ??= 35;
    else if (e.type === Ev.DuckLost) best ??= 12;
  }
  return best;
}
