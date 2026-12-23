/** Profiles on this device: loading, saving and every change the game makes to them. */
import { SKIN_PRICE, TRAIL_PRICE, type SkinId, type TrailId } from './catalog';
import { cleanName, LEVEL_SLOTS, MAX_PROFILES, migrate, newProfile, validate, VERSION, type Profile, type SaveData } from './data';

export const KEY = 'patalancha';
export const CORRUPT_KEY = `${KEY}.corrupt`;
/** Imported files bigger than this are not saves. */
const MAX_IMPORT = 200_000;

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export interface LevelResult { level: number; won: boolean; stars: number; score: number; pearls: number; paths?: number }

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

  /** Books a finished level. Returns whether the score is a new record. */
  finish(r: LevelResult): boolean {
    const p = this.profile, key = String(r.level);
    const record = r.won && r.score > (p.best[key] ?? 0);
    // Pearls picked up count even when the level is lost.
    p.pearls += r.pearls;
    // A path travelled counts too, however the level ended.
    if (r.paths) p.paths[key] = (p.paths[key] ?? 0) | r.paths;
    if (r.won) {
      p.unlocked = Math.max(p.unlocked, Math.min(LEVEL_SLOTS, r.level + 1));
      p.stars[key] = Math.max(p.stars[key] ?? 0, r.stars);
      if (record) p.best[key] = r.score;
    }
    this.save();
    return record;
  }

  /** Buys the skin if needed and puts it on. False when the pearls are not enough. */
  wearSkin(id: SkinId): boolean {
    const p = this.profile;
    if (!p.skins.includes(id)) {
      if (p.pearls < SKIN_PRICE[id]) return false;
      p.pearls -= SKIN_PRICE[id];
      p.skins.push(id);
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
