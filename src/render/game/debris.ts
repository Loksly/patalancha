/** Bodies sent flying: popped grime and ducks blown off their feet. Pure show, the sim forgot them already. */
export interface Flying {
  /** 0..3 grime kinds, 4 a duck. */
  kind: number;
  x: number; y: number; z: number; floor: number; vx: number; vy: number; vz: number;
  yaw: number; pitch: number; spin: number; age: number; life: number; scale: number;
}

export class Debris {
  readonly list: Flying[] = [];
  constructor(private readonly max = 420) {}

  throw(kind: number, x: number, z: number, fromX: number, fromZ: number, power: number, scale: number, floor = 0): void {
    if (this.list.length >= this.max) this.list.shift();
    const dx = x - fromX, dz = z - fromZ, d = Math.hypot(dx, dz) + 0.3;
    const push = power * (0.6 + Math.random() * 0.6);
    this.list.push({
      kind, x, y: floor + 0.2, floor, z, scale,
      vx: (dx / d) * push + (Math.random() - 0.5) * 2.5,
      vz: (dz / d) * push + (Math.random() - 0.5) * 2.5,
      vy: 6 + Math.random() * 7 * Math.min(1.4, power / 6),
      yaw: Math.random() * 6.28, pitch: 0, spin: 7 + Math.random() * 10,
      age: 0, life: 0.85 + Math.random() * 0.35,
    });
  }

  /** Scooped up by the wave: flung forward (-z) at about its speed, turning over and over. */
  carry(kind: number, x: number, z: number, speed: number, scale: number, floor = 0): void {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({
      kind, x, y: floor + 1.8, floor, z: z + 1.2, scale,
      vx: (Math.random() - 0.5) * 9, vz: -speed * (0.65 + Math.random() * 0.35), vy: 8 + Math.random() * 8,
      yaw: Math.random() * 6.28, pitch: 0, spin: 9 + Math.random() * 9,
      age: 0, life: 0.6 + Math.random() * 0.4,
    });
  }

  update(dt: number): void {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i]!;
      f.age += dt;
      if (f.age >= f.life) { list.splice(i, 1); continue; }
      f.vy -= 24 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.yaw += f.spin * dt * 0.6; f.pitch += f.spin * dt;
    }
  }
}
