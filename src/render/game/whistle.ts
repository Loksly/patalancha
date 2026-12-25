/** What the lifeguard's whistle does, made visible: its reach on the water and the fright on the faces inside it. */
import { AdditiveBlending, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { WHISTLE_REACH } from '../../sim/constants';

const FACES = 220;
/** Seconds the ring takes to open, and to be gone. */
const OPEN = 0.45, GONE = 0.9;

function ring(): Mesh {
  const size = WHISTLE_REACH * 2.2;
  return new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uAge: { value: 9 }, uStill: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uAge, uStill; varying vec2 p;
      void main(){
        float d = length(p), reach = ${WHISTLE_REACH.toFixed(1)};
        // Where it carries to: always there, faintly; with less motion it is all there is.
        float edge = smoothstep(.16, 0., abs(d - reach)) * step(.35, fract(atan(p.y, p.x) * 5.1)) * (.3 + .25 * uStill);
        float r = reach * min(1., uAge / ${OPEN}), fade = (1. - smoothstep(${OPEN}, ${GONE}, uAge)) * (1. - uStill);
        // The blast: a bright front with two echoes behind it.
        float wave = smoothstep(.4, 0., abs(d - r)) + .5 * smoothstep(.25, 0., abs(d - r + 1.1)) + .25 * smoothstep(.2, 0., abs(d - r + 2.1));
        float alpha = max(edge, wave * fade);
        if (alpha <= .01) discard;
        gl_FragColor = vec4(mix(vec3(.3, 1., .9), vec3(1.), wave * fade), alpha);
        #include <colorspace_fragment>
      }`,
  }));
}

/** Wide eyes, a gaping mouth, a hand clapped over each ear and a drop of sweat, pasted in front of each face. */
function faces(jolt: InstancedBufferAttribute): InstancedMesh {
  const geometry = new PlaneGeometry(1, 1);
  geometry.setAttribute('jolt', jolt);
  return new InstancedMesh(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute float jolt; varying vec2 q;
      void main(){ q = position.xy * 2.;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
        float size = length(instanceMatrix[0].xyz);
        mv.xy += position.xy * size * (1. + jolt * .25);
        // Pulled toward the eye: the body it is pasted on bulges further than a flat card.
        mv.xyz *= 1. - size * .9 / length(mv.xyz);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 q;
      float disc(vec2 c, float r){ return smoothstep(r + .03, r - .03, length(q - c)); }
      void main(){
        vec2 m = vec2(abs(q.x), q.y), side = vec2(sign(q.x) * .25, .14);
        // A patch of its own colour wipes the scowl, and the fright is drawn on it.
        float blank = smoothstep(1.1, .8, length((q - vec2(0., -.04)) / vec2(.66, .6)));
        float rim = disc(side, .27), eye = disc(side, .21), pupil = disc(side - vec2(0., .02), .085);
        float mouth = smoothstep(1.1, .9, length((q - vec2(0., -.32)) / vec2(.14, .2)));
        float mitt = smoothstep(1.06, .94, length((m - vec2(.76, .02)) / vec2(.2, .32)));
        float inner = smoothstep(1.06, .94, length((m - vec2(.76, .02)) / vec2(.12, .23)));
        float sweat = smoothstep(1.1, .9, length((q - vec2(.64, .66)) / vec2(.11, .18)));
        vec3 ink = vec3(.06, .02, .16);
        vec4 c = vec4(0.);
        c = mix(c, vec4(.76, .7, .92, 1.), blank);
        c = mix(c, vec4(ink, 1.), max(rim, mitt));
        c = mix(c, vec4(1.), eye);
        c = mix(c, vec4(ink, 1.), max(pupil, mouth));
        c = mix(c, vec4(1., .55, .2, 1.), inner);
        c = mix(c, vec4(.1, .7, 1., 1.), sweat);
        if (c.a < .02) discard;
        gl_FragColor = c;
        #include <colorspace_fragment>
      }`,
  }), FACES);
}

export class Whistle {
  readonly group = new Group();
  private readonly ring = ring();
  private readonly jolt = new InstancedBufferAttribute(new Float32Array(FACES), 1);
  private readonly faces = faces(this.jolt);
  private readonly at = new Matrix4();
  private blew = -9;
  private n = 0;
  /** 1 just after a blast, gone soon. */
  private kick = 0;

  constructor() {
    this.faces.frustumCulled = false;
    this.ring.renderOrder = 1;
    this.faces.renderOrder = 4;
    this.group.add(this.ring, this.faces);
  }

  blow(time: number): void { this.blew = time; }
  reset(): void { this.blew = -9; }

  /** `on`: whether anybody in the flock carries a whistle. */
  begin(on: boolean, x: number, y: number, z: number, time: number, calm: boolean): void {
    this.n = 0;
    this.group.visible = on;
    if (!on) return;
    const u = (this.ring.material as ShaderMaterial).uniforms, age = time - this.blew;
    this.ring.position.set(x, y + 0.08, z);
    u.uAge!.value = age;
    u.uStill!.value = calm ? 1 : 0;
    this.kick = calm ? 0 : Math.max(0, 1 - age / 0.6);
  }

  /** One of the Grime within reach: its face is at `x, y, z`, `size` across. */
  scare(x: number, y: number, z: number, size: number): void {
    if (this.n >= FACES) return;
    this.faces.setMatrixAt(this.n, this.at.makeScale(size, size, size).setPosition(x, y, z));
    this.jolt.setX(this.n++, this.kick);
  }

  commit(): void {
    this.faces.count = this.n;
    this.faces.instanceMatrix.needsUpdate = this.jolt.needsUpdate = true;
  }
}
