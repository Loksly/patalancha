/** Visual target of the game, not the game. ?shot=battle|skins|family|bosses  &t=seconds frozen (omit to run live) */
import '@fontsource/lilita-one';
import { Color, Mesh, Vector3 } from 'three';
import { bossGeometry, type BossId } from './render/bosses';
import { decorGeometry } from './render/decor';
import { Fx, POWDER } from './render/fx';
import { gateMesh } from './render/gate';
import { clock, Herd, toyMaterial } from './render/materials';
import { bathBombGeometry, duckGeometry, grimeGeometry, SKINS, type GrimeKind } from './render/models';
import { BATHROOM, Stage } from './render/stage';

const q = new URLSearchParams(location.search), shot = q.get('shot') ?? 'battle', frozen = q.get('t');
await document.fonts.load('40px "Lilita One"');
let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); if (frozen) Math.random = rand;
const stage = new Stage(document.querySelector('canvas')!, BATHROOM, (q.get('q') as 'high') ?? 'high'), { scene } = stage, rubber = toyMaterial();
const fx = new Fx(stage.field); scene.add(fx.group);
const add = (g: ConstructorParameters<typeof Mesh>[0], x: number, y: number, z: number, s = 1, ry = 0) => { const m = new Mesh(g, rubber); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
let tick: (t: number, dt: number) => void = () => {};

if (shot === 'battle') {
  const foam = decorGeometry('foam');
  for (const [k, c, x, z, s, r] of [['soap', 0xff9ccf, -14, -14, 1, 0.5], ['sponge', 0xffd23c, 15, -22, 1, -0.4], ['bottle', 0xff7a3d, -15, -42, 1.1, 0.3], ['ring', 0xff4f6e, 13.5, -2, 1, 0], ['bottle', 0x7b6cff, 17, -50, 1.1, -0.3], ['soap', 0x9be36a, 15, -72, 1.2, 1]] as const) add(decorGeometry(k, c), x, -9, z, s, r);
  for (let i = 0; i < 26; i++) add(foam, (i % 2 ? 1 : -1) * (9 + rand() * 18), -9.2, 10 - i * 4.4, 0.5 + rand() * 0.9, rand() * 6);
  const flock = new Herd(duckGeometry('classic'), rubber, 200), mates = new Herd(duckGeometry('pirate'), rubber, 200), gunk = new Herd(grimeGeometry('gunk'), rubber, 1500), crust = new Herd(grimeGeometry('crust'), rubber, 60), drops = new Herd(bathBombGeometry(0xffffff, 0xbff4ff, 'far'), toyMaterial({ bleed: 0.9 }), 400, false);
  scene.add(flock.mesh, mates.mesh, gunk.mesh, crust.mesh, drops.mesh);
  for (let i = 0; i < 9; i++) { const g = gateMesh('+1', 'good', 3.2, rubber); g.position.set(-2.75, 0, -5.5 - i * 4.2); scene.add(g); }
  const bad = gateMesh('×3', 'power', 4.6, rubber, 2.3); bad.position.set(-2.6, 0, -47); scene.add(bad);
  const bombs = [[2.4, -13.5, 0], [1.6, -28, 1]].map(([x, z, p]) => ({ x: x!, z: z!, p: p!, m: add(bathBombGeometry(...POWDER[p!]!, 'hero'), x!, 0, z!, 1.15) }));
  const ducks = [...Array(64)].map((_, i) => { const r = Math.sqrt(i) * 0.37, a = i * 2.4; return { x: -2.1 + Math.cos(a) * r * 0.85, z: 1.6 + Math.sin(a) * r, p: rand() * 6 }; });
  const foes = [...Array(620)].map((_, i) => ({ x: 0.15 + ((i % 8) + rand() * 0.6) * 0.54, z: -10 - Math.floor(i / 8) * 0.8 - rand() * 0.4, p: rand() * 6, s: 0.72 + rand() * 0.2, big: i % 47 === 20 }));
  const blast = [1.0, 1.9], purple = new Color(0xc24bff); let done = 0;
  tick = (t) => {
    flock.begin(); mates.begin(); gunk.begin(); crust.begin(); drops.begin();
    ducks.forEach((d, i) => { const b = Math.sin(t * 5 + d.p); (i % 9 === 4 ? mates : flock).put(d.x, b * 0.05, d.z, Math.sin(t * 1.3 + d.p) * 0.16 + (i % 17 === 3 ? 0.9 : 0), b * 0.07, Math.cos(t * 4 + d.p) * 0.08, 0.6, 0.6 * (1 + b * 0.04)); if (i % 2 === 0) stage.field.foam(d.x, d.z + 0.35, 0.34, 0.09);
      for (let k = 0; k < 3; k++) { const u = (t * 1.7 + d.p + k / 3) % 1; if (i % 2) drops.put(d.x * (1 - u * 0.2) + u * 1.4, 0.7, d.z - 0.6 - u * 17, 0, 0, 0, 0.17); } });
    if (done < 2 && t >= blast[done]!) { const b = bombs[done]!; fx.bathBomb(b.x, b.z, done ? 4.2 : 3.6, POWDER[b.p]!); b.m.visible = false; foes.filter((f) => Math.hypot(f.x - b.x, f.z - b.z) < 3.4).slice(0, 26).forEach((f) => fx.splat(f.x, 0.5, f.z, purple)); done++; }
    for (const f of foes) { let dx = 0, y = 0, dz = 0, spin = 0, s = f.s; let gone = false;
      bombs.forEach((b, i) => { const e = t - blast[i]!, r = Math.hypot(f.x - b.x, f.z - b.z); if (e > 0 && r < 3.7) { if (e > 0.95) gone = true; const p = 1 - r / 5; dx += ((f.x - b.x) / (r + 0.2)) * e * 9 * p; dz += ((f.z - b.z) / (r + 0.2)) * e * 9 * p; y += e * 13 * p - e * e * 14; spin = e * 9; s *= 1 - Math.max(0, e - 0.7) * 3; } });
      if (gone || y < -1) continue; const hop = Math.abs(Math.sin(t * 6 + f.p)); (f.big ? crust : gunk).put(f.x + dx, y + hop * 0.12, f.z + dz + t * 0.6, Math.sin(f.p) * 0.3, spin, Math.sin(t * 6 + f.p) * 0.1 + spin * 0.4, f.big ? s * 1.25 : s, (f.big ? 1.25 : 1) * s * (0.92 + hop * 0.14)); if (!spin && f.z > -30 && Math.sin(f.p * 9) > 0.6) stage.field.foam(f.x, f.z + t * 0.6, 0.45, 0.03); }
    for (const h of [flock, mates, gunk, crust, drops]) h.commit(); };
} else if (shot === 'skins') SKINS.forEach((s, i) => add(duckGeometry(s, 'hero'), ((i % 3) - 1) * 2.7, 0, 1.5 - Math.floor(i / 3) * 3, 1.5, Math.PI - 0.45));
else if (shot === 'family') (['gunk', 'fluff', 'crust', 'mold'] as GrimeKind[]).forEach((k, i) => { add(grimeGeometry(k, 'hero'), (i % 2 ? 1.6 : -1.6), 0, i < 2 ? 0 : -4, 2.3, i % 2 ? -0.2 : 0.2); });
else (['plug', 'grease', 'hairkraken', 'clog'] as BossId[]).forEach((k, i) => { if (!q.get('id') || q.get('id') === k) add(bossGeometry(k), 0, 0, q.get('id') ? -4 : -i * 9, 1); });

const close = shot !== 'battle' && !(shot === 'bosses' && !q.get('id'));
let time = 0; const cam = q.get('cam')?.split(',').map(Number);
const step = (dt: number) => { time += dt; clock.value = time; tick(time, dt); fx.update(dt); stage.frame(0, 0, 0, shot === 'battle' ? -0.8 : 0, fx.trauma, time);
  if (close) { stage.camera.fov = 34; stage.camera.position.set(0, shot === 'bosses' ? 6 : 8.5, shot === 'bosses' ? 13 : 13); stage.camera.lookAt(0, shot === 'bosses' ? 2.2 : 0.2, shot === 'bosses' ? -4 : -2.6); stage.camera.updateProjectionMatrix(); }
  if (cam) { stage.camera.position.set(cam[0]!, cam[1]!, cam[2]!); stage.camera.lookAt(new Vector3(cam[3], cam[4], cam[5])); }
  stage.render(0, dt); };
const fit = () => stage.resize(innerWidth, innerHeight, Math.min(2, devicePixelRatio)); fit(); addEventListener('resize', fit);
if (frozen) { const n = Math.round(+frozen * 60); for (let i = 0; i < n; i++) step(1 / 60); }
else { let last = performance.now(); const loop = (now: number) => { step(Math.min(0.05, (now - last) / 1000)); last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
Object.assign(window, { __ready: true, __info: () => stage.gl.info.render });
