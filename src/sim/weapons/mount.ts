/** Where a toy is fired from and with how much behind it. */
export interface Mount {
  x: number; s: number;
  /** Damage per second the droplets of these ducks would have done. */
  power: number;
  /** A patosaurio's: the giant version. */
  big: boolean;
  /** 1, or more for level 2 and for a patosaurio. */
  size: number;
}
