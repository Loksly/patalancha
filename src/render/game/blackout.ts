/**
 * The blackout. Darkness is one sheet laid over the finished picture, which multiplies everything by a
 * deep blue except round the lights the game still has: the flock, the gates and the bombs. The Grime's
 * eyes are drawn on top of it, and the light comes back as a ring that spreads out from the flock.
 */
import {
  AdditiveBlending, Color, CustomBlending, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh,
  PlaneGeometry, ShaderMaterial, SrcColorFactor, Vector3, Vector4, ZeroFactor,
} from 'three';
import { bruteScale } from '../../sim/combat';
import { K_BRUTE } from '../../sim/pools';
import type { Block, Game } from '../../sim/state';
import type { Offset } from './track';

const LIGHTS = 20, EYES = 160, ROCKETS = 9, SPARKS = 36;
/** Distance swum while the lights go out, and the same with less motion, both ways. */
const OUT = 14, SLOW = 30;
/** A bomb's flash: how far it reaches and how long it shows the horde. */
const FLASH = 12, SHOWS = 2.4;

const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** How much of this point is dark: the lights go out from far to near and return in a ring from the flock. */
const DARK_GLSL = `
  uniform float uAmount, uFront, uRing; uniform vec3 uFlock;
  float darkAt(vec3 p){ return uAmount * smoothstep(uFront - 6., uFront + 6., -p.z) * smoothstep(uRing - 9., uRing, distance(p.xz, uFlock.xz)); }`;

export class Blackout {
  readonly group = new Group();
  private readonly uniforms = {
    uAmount: { value: 0 }, uFront: { value: 0 }, uRing: { value: 0 }, uFlock: { value: new Vector3() },
    uDeck: { value: 0 }, uTime: { value: 0 },
    uLight: { value: Array.from({ length: LIGHTS }, () => new Vector4()) }, uPower: { value: new Array<number>(LIGHTS).fill(0) },
  };
  private readonly sheet: Mesh;
  private readonly eyes: Mesh;
  private readonly show: Mesh;
  private readonly eyeGeometry = new InstancedBufferGeometry();
  private readonly eyeAt = new InstancedBufferAttribute(new Float32Array(EYES * 4), 4);
  private readonly showTime = { value: 0 };
  private readonly showFrom = { value: new Vector3() };
  /** Bombs seen alive, and the flashes left by those that went off. */
  private readonly live = new Set<Block>();
  private flashes: { at: Vector3; born: number }[] = [];
  private game?: Game;

  constructor() {
    const screen = new PlaneGeometry(2, 2);
    this.sheet = new Mesh(screen, new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
      uniforms: this.uniforms,
      vertexShader: `varying vec3 ray;
        void main(){ vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); ray = transpose(mat3(viewMatrix)) * (v.xyz / v.w);
          gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `varying vec3 ray; uniform vec4 uLight[${LIGHTS}]; uniform float uPower[${LIGHTS}], uDeck;${DARK_GLSL}
        void main(){
          vec3 d = normalize(ray);
          // Where this pixel lands on the water; the sky counts as very far away.
          float t = d.y < -.02 ? min((uDeck - cameraPosition.y) / d.y, 220.) : 220.;
          float dark = darkAt(cameraPosition + d * t);
          float warm = 0., cool = 0.;
          for (int i = 0; i < ${LIGHTS}; i++) {
            if (uPower[i] <= 0.) continue;
            vec3 to = uLight[i].xyz - cameraPosition;
            float lit = uPower[i] * smoothstep(uLight[i].w, uLight[i].w * (i < 2 ? .25 : .4), length(to - d * dot(to, d)));
            if (i < 2) warm = max(warm, lit); else cool = max(cool, lit);
          }
          vec3 night = vec3(.022, .042, .17);
          vec3 c = mix(night, vec3(1.), cool);
          c = max(c, mix(night, vec3(1.12, .86, .5), warm));
          gl_FragColor = vec4(mix(vec3(1.), c, dark), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.sheet.renderOrder = 10;

    this.eyeGeometry.index = screen.index;
    this.eyeGeometry.setAttribute('position', screen.getAttribute('position'));
    this.eyeGeometry.setAttribute('eye', this.eyeAt);
    this.eyes = new Mesh(this.eyeGeometry, new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: `attribute vec4 eye; uniform float uTime; varying vec2 q; varying float shown, shut;${DARK_GLSL}
        void main(){
          q = position.xy;
          shown = smoothstep(.3, .9, darkAt(eye.xyz));
          // A slow blink now and then, each in its own time.
          shut = smoothstep(.94, .99, sin(uTime * 1.3 + eye.x * 5. + eye.z));
          vec4 mv = viewMatrix * vec4(eye.xyz, 1.); mv.xy += position.xy * eye.w * vec2(1., .5);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec2 q; varying float shown, shut;
        void main(){
          vec2 e = vec2(abs(q.x) - .24, (q.y + (abs(q.x) - .24) * -.25) * .5);
          float d = length(vec2(e.x, e.y / max(.12, 1. - shut)));
          float core = smoothstep(.17, .11, d), glow = exp(-d * 8.) * .6;
          float pupil = smoothstep(.06, .035, length(vec2(e.x + .03 * sign(q.x), e.y))) * (1. - shut);
          gl_FragColor = vec4(mix(vec3(1., .9, .25), vec3(.25, .02, .2), pupil), max(core, glow) * shown);
          #include <colorspace_fragment>
        }`,
    }));
    this.eyes.renderOrder = 11;

    const sparks = new InstancedBufferGeometry(), seed = new Float32Array(ROCKETS * SPARKS * 2);
    for (let r = 0, i = 0; r < ROCKETS; r++) for (let k = 0; k < SPARKS; k++) seed.set([r, k], i++ * 2);
    sparks.index = screen.index;
    sparks.setAttribute('position', screen.getAttribute('position'));
    sparks.setAttribute('seed', new InstancedBufferAttribute(seed, 2));
    sparks.instanceCount = ROCKETS * SPARKS;
    this.show = new Mesh(sparks, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uTime: this.showTime, uFrom: this.showFrom, uTones: { value: [0x20f0ff, 0xff40c8, 0xffd21f, 0x7cff6a].map((c) => new Color(c)) } },
      vertexShader: `attribute vec2 seed; uniform float uTime; uniform vec3 uFrom, uTones[4]; varying vec2 q; varying vec3 tone; varying float a;
        void main(){
          q = position.xy;
          float r = seed.x, age = uTime - r * .38, side = mod(r, 2.) < 1. ? -1. : 1.;
          vec3 centre = uFrom + vec3(side * (3. + mod(r * 5.3, 7.)), 3.5 + mod(r * 2.9, 5.), -10. - mod(r * 11.7, 34.));
          float turn = seed.y * 2.39996, lift = 1. - 2. * (seed.y + .5) / ${SPARKS}.;
          vec3 way = vec3(cos(turn) * sqrt(1. - lift * lift), lift, sin(turn) * sqrt(1. - lift * lift));
          vec3 p = centre + way * 4.6 * (1. - exp(-age * 3.)) - vec3(0., age * age * .9, 0.);
          a = step(0., age) * (1. - smoothstep(.9, 1.9, age));
          tone = uTones[int(mod(r, 4.))];
          vec4 mv = viewMatrix * vec4(p, 1.); mv.xy += position.xy * 1.3 * a;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec2 q; varying vec3 tone; varying float a;
        void main(){
          float glow = smoothstep(.5, 0., length(q));
          gl_FragColor = vec4(tone * 1.5 + .5 * glow * glow, glow * a);
          #include <colorspace_fragment>
        }`,
    }));
    this.show.renderOrder = 12;

    for (const m of [this.sheet, this.eyes, this.show]) { m.frustumCulled = false; m.visible = false; this.group.add(m); }
  }

  /** How much of the hotel still has its lights on: 1 as ever, 0 dark, and above 1 once the party is back. */
  update(game: Game, time: number, deck: number, at: (s: number) => Offset, calm: boolean): number {
    if (game !== this.game) { this.game = game; this.live.clear(); this.flashes = []; }
    const span = game.level.blackout, s = game.flock.s, u = this.uniforms;
    const on = !!span && s >= span[0];
    this.sheet.visible = this.eyes.visible = on && s < span[1] + 30;
    this.show.visible = false;
    if (!span || !on) return 1;
    const [out, back] = span, gone = clamp((s - out) / (calm ? SLOW : OUT)), returned = s - back;
    // The windows go first and the dark follows them in; with less motion it is all one slow fade.
    u.uAmount.value = calm ? gone * (1 - clamp(returned / SLOW)) : 1;
    // Ahead of the sky at first, so the hotel is seen losing its windows before the night reaches it.
    u.uFront.value = calm ? -1e5 : s - 30 + 290 * (1 - clamp((s - out - 6) / OUT)) ** 2;
    u.uRing.value = calm || returned < 0 ? -20 : returned * 10;
    u.uDeck.value = deck;
    u.uTime.value = calm ? 0 : time;
    const here = at(s), x = here.x + game.flock.x;
    u.uFlock.value.set(x, here.y, -s);
    if (returned >= 0 && !calm) {
      // Timed by distance so that it waits with the game when it is paused.
      this.show.visible = returned < 45;
      this.showTime.value = returned / 7;
      this.showFrom.value.set(at(back).x, at(back).y, -back - 12);
    }
    if (this.sheet.visible) { this.lights(game, x, here.y, at); this.watch(game, at); }
    if (returned >= 0) return 2 * clamp(returned / 12);
    return 1 - clamp((s - out) / (calm ? SLOW : 9));
  }

  private lights(game: Game, x: number, y: number, at: (s: number) => Offset): void {
    const { uLight, uPower } = this.uniforms, f = game.flock;
    let n = 0;
    const lamp = (px: number, py: number, pz: number, radius: number, power = 1): void => {
      if (n >= LIGHTS || power <= 0) return;
      uLight.value[n]!.set(px, py, pz, radius);
      uPower.value[n++] = power;
    };
    // The flock carries its own halo, one lamp at each end of it.
    const wide = Math.max(3.8, f.halfW * 1.35 + 0.8);
    lamp(x, y + 0.5, -(f.s + Math.min(3, f.halfD * 0.5) + 0.5), wide);
    lamp(x, y + 0.5, -(f.s - Math.min(5, f.halfD * 0.6)), wide);
    const now = game.time;
    this.flashes = this.flashes.filter((l) => now - l.born < SHOWS);
    for (const b of game.blocks) {
      if (b.type !== 'bomb') continue;
      if (b.alive) { if (b.s - f.s < 80) this.live.add(b); } else if (this.live.delete(b)) {
        const o = at(b.s);
        this.flashes.push({ at: new Vector3(o.x + b.x, o.y + 0.5, -b.s), born: now });
      }
    }
    for (const l of this.flashes) lamp(l.at.x, l.at.y, l.at.z, FLASH, clamp((SHOWS - (now - l.born)) / 0.7) * clamp((now - l.born) / 0.15));
    for (const g of game.gates) {
      if (g.used || g.passed || g.s - f.s > 75) continue;
      const o = at(g.s);
      lamp(o.x + g.x, o.y + 1.2, -g.s, g.item.w * 0.75);
    }
    for (const b of this.live) {
      if (!b.alive || b.s < f.s - 4) continue;
      const o = at(b.s);
      lamp(o.x + b.x, o.y + 0.6, -b.s, 1.9);
    }
    uPower.value.fill(0, n);
  }

  /** A pair of eyes for one in nine of the Grime: where it is, never how much of it. Grandullones always. */
  private watch(game: Game, at: (s: number) => Offset): void {
    const e = game.enemies, data = this.eyeAt.array as Float32Array;
    let n = 0;
    for (let i = 0; i < e.high && n < EYES; i++) {
      const brute = e.kind[i] === K_BRUTE, ahead = e.s[i]! - game.flock.s;
      if (!e.alive[i] || e.door[i]! >= 0 || ahead < -2 || ahead > 80 || (!brute && i % 9)) continue;
      const o = at(e.s[i]!), size = brute ? bruteScale(e.hp[i]!) : 1;
      data.set([o.x + e.x[i]!, o.y + (brute ? size * 0.62 : 0.7), -e.s[i]! + (brute ? size * 0.4 : 0), brute ? size * 1.1 : 1.25], n++ * 4);
    }
    this.eyeGeometry.instanceCount = n;
    this.eyeAt.needsUpdate = true;
  }
}

