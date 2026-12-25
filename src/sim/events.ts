/** What happened during a step, for render, audio and haptics. Records are preallocated and reused. */
export const enum Ev {
  Kill, Gate, Blast, Merge, Split, DuckLost, DuckGain, Hit, Pearl, Avalanche, Combo,
  DoorOpen, Break, Upgrade, Role, Shield, ChargeFlip, Bite, Win, Lose, Wake, Fork, Leap, Land,
  BossEnter, BossTell, BossStrike, BossOpen, BossHit, BossRage, BossDie, BossGone,
  Weapon, WeaponEnd, Burst, Throw, Soak,
  /** A loaded leap lets go. */
  Fling,
  /** Something bounced off a lid; the halves of a boss: one bubbles, then they change places. */
  BossBlock, BossBubble, BossTurn,
  /** The lid flies off, and is taken up again. */
  BossGong, BossLid,
  /** A fireduck throws; `id` is its body. */
  Lob,
  /** The lights go out, or with `a` set come back. */
  Blackout,
  /** The lifeguard blows: only heard with Grime in reach. `a` is how many carry a whistle. */
  Whistle,
  /** A plait undone (`a` is what it took off the head) or taken back; yarn that catches the flock, and is shaken off. */
  Braid, BraidBack, Tangle, Shake,
  /** Pelukraken gets more dishevelled; `a` is the step. */
  Mess,
  /** A thing shot back into El Gran Atasco (`a` is what it took off, `b` which thing), or taken back by it. */
  Junk, JunkBack,
  /** The Avalanche has filled by itself for the last blow: the button should throb. */
  Patalancha,
}
/** Why something died, carried in `b` of Kill and DuckLost. */
export const enum Cause { Shot, Contact, Blast, Avalanche, Drain, Brush, Gate, Landing, Boss, Toy }

export interface GameEvent { type: Ev; x: number; s: number; a: number; b: number; id: number }

export class EventQueue {
  readonly list: GameEvent[];
  length = 0;
  constructor(capacity = 2048) {
    this.list = Array.from({ length: capacity }, () => ({ type: Ev.Kill, x: 0, s: 0, a: 0, b: 0, id: 0 }));
  }
  clear(): void { this.length = 0; }
  push(type: Ev, x: number, s: number, a = 0, b = 0, id = 0): void {
    const e = this.list[this.length];
    if (!e) return;
    e.type = type; e.x = x; e.s = s; e.a = a; e.b = b; e.id = id;
    this.length++;
  }
}
