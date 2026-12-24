/** Profiles on this device: loading, saving and every change the game makes to them. */
import { SKIN_PRICE, TRAIL_PRICE, type SkinId, type TrailId } from './catalog';
import { LEVELS } from '../levels';
import { beats, keepBest, type Recording } from '../ghost/recording';
import { award, book, type Gain, type Outcome } from '../progress/book';
import { chestPrize, chestState, type ChestId, type Prize } from '../progress/chests';
import { cleanName, MAX_PROFILES, migrate, newProfile, validate, VERSION, type Profile, type SaveData } from './data';

export const KEY = 'patalancha';
export const CORRUPT_KEY = `${KEY}.corrupt`;
/** Imported files bigger than this are not saves. Six players with every ghost stay well under it. */
const MAX_IMPORT = 500_000;

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export class Store {
  data: SaveData;
  /** True when the save could not be read and was set aside. */
  recovered = false;
  private counter = 0;

  constructor(private readonly storage: StorageLike | null) {
    this.data = this.read();
  }

  private fresh(): SaveData {
    const p = newProfile(this.newId());
    return { v: VERSION, active: p.id, profiles: [p] };
  }

  private newId(): string {
    return `p${Date.now().toString(36)}${(this.counter++).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  }

  private read(): SaveData {
    let text: string | null = null;
    // Private modes may refuse even to read; the game then runs without keeping anything.
    try { text = this.storage?.getItem(KEY) ?? null; } catch { return this.fresh(); }
    if (text === null) return this.fresh();
    try {
      const data = validate(migrate(JSON.parse(text)));
      if (data) return data;
    } catch { /* not JSON: set aside below */ }
    this.recovered = true;
    this.write(CORRUPT_KEY, text);
    return this.fresh();
  }

  private write(key: string, value: string): boolean {
    try {
      this.storage?.setItem(key, value);
      return !!this.storage;
    } catch {
      return false;
    }
  }

  save(): boolean { return this.write(KEY, JSON.stringify(this.data)); }

  get profile(): Profile {
    return this.data.profiles.find((p) => p.id === this.data.active) ?? this.data.profiles[0]!;
  }

  select(id: string): void {
    if (this.data.profiles.some((p) => p.id === id)) this.data.active = id;
    this.save();
  }

  /** A new profile inherits how the device is set up, not anyone's progress. */
  add(name: string): Profile | null {
    if (this.data.profiles.length >= MAX_PROFILES) return null;
    const p = newProfile(this.newId(), cleanName(name));
    p.settings = { ...this.profile.settings };
    this.data.profiles.push(p);
    this.data.active = p.id;
    this.save();
    return p;
  }

  rename(name: string): void {
    this.profile.name = cleanName(name);
    this.save();
  }

  /** The last profile is replaced by an empty one: there is always somebody to play. */
  remove(id: string): void {
    this.data.profiles = this.data.profiles.filter((p) => p.id !== id);
    if (!this.data.profiles.length) this.data.profiles.push(newProfile(this.newId()));
    if (!this.data.profiles.some((p) => p.id === this.data.active)) this.data.active = this.data.profiles[0]!.id;
    this.save();
  }

  /** Books a finished run: stars, records, feathers and badges. */
  finish(r: Outcome): Gain {
    const gain = book(this.profile, r, LEVELS);
    this.save();
    return gain;
  }

  /** Remembers a won run as the ghost of its level, if it is the best one. */
  keepGhost(key: string, run: Recording): void {
    if (keepBest(this.profile.ghosts, key, run)) this.save();
  }

  /** Remembers a won run of the wave of `date`, if it is the best of that day. Only one day is kept. */
  keepWave(date: string, run: Recording): void {
    const had = this.profile.wave;
    if (had?.date === date && had.run.h === run.h && !beats(run, had.run)) return;
    this.profile.wave = { date, run };
    this.save();
  }

  /** Opens a chest once its stars are there. Null when they are not, or it was already open. */
  openChest(id: ChestId): Prize | null {
    const p = this.profile;
    if (chestState(p, id) !== 'ready') return null;
    const prize = chestPrize(p, id);
    p.chests.push(id);
    p.pearls += prize.pearls;
    if (prize.skin) p.skins.push(prize.skin);
    if (prize.trail) p.trails.push(prize.trail);
    award(p, LEVELS);
    this.save();
    return prize;
  }

  /** Buys the skin if needed and puts it on. False when the pearls are not enough. */
  wearSkin(id: SkinId): boolean {
    const p = this.profile;
    if (!p.skins.includes(id)) {
      if (p.pearls < SKIN_PRICE[id]) return false;
      p.pearls -= SKIN_PRICE[id];
      p.skins.push(id);
      award(p, LEVELS);
    }
    p.skin = id;
    this.save();
    return true;
  }

  wearTrail(id: TrailId): boolean {
    const p = this.profile;
    if (!p.trails.includes(id)) {
      if (p.pearls < TRAIL_PRICE[id]) return false;
      p.pearls -= TRAIL_PRICE[id];
      p.trails.push(id);
    }
    p.trail = id;
    this.save();
    return true;
  }

  export(): string { return JSON.stringify(this.data, null, 2); }

  /** Replaces everything with an exported file. False, and nothing changes, when it is not a save. */
  import(text: string): boolean {
    if (text.length > MAX_IMPORT) return false;
    try {
      const data = validate(migrate(JSON.parse(text)));
      if (!data) return false;
      this.data = data;
      this.save();
      return true;
    } catch {
      return false;
    }
  }
}
