/**
 * The crown of water a landing throws up: a thin bowl of rounded lobes, clear in the middle and bright
 * at the lip, with a bead of water flying off the tip of each one.
 */
import { Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, ShaderMaterial, SphereGeometry } from 'three';

const SECONDS = 0.85;
const LOBES = 11;
/** Beads per lobe: the big one at the tip and two smaller ones trailing it. */
const BEADS = [[0, 1, 0.34], [0.09, 0.8, 0.2], [-0.11, 0.66, 0.15]] as const;

/** Radius of the foot, reach of the lip beyond it, and height, `u` of the way through. */
const foot = (u: number): number => 1.2 + 4 * (1 - (1 - u) ** 2.4);
const flare = (u: number): number => 0.9 + u * 1.6;
const rise = (u: number): number => Math.sin(Math.PI * u ** 0.65) * (1 - u * 0.25);
/** Height of each lobe: not all alike. */
const tall = (a: number): number => 2.9 * (1 + 0.22 * Math.sin(a * 3 + 1.7));

export class Crown {
  readonly group = new Group();
  private readonly sheet: Mesh;
  private readonly beads: InstancedMesh;
  private readonly age = { value: 9 };
  private readonly dummy = new Object3D();

  constructor() {
    const g = new CylinderGeometry(1, 1, 1, LOBES * 12, 10, true).translate(0, 0.5, 0);
    this.sheet = new Mesh(g, new ShaderMaterial({
      uniforms: { uAge: this.age }, transparent: true, side: DoubleSide, forceSinglePass: true, depthWrite: false,
      vertexShader: `uniform float uAge; varying vec2 vUv; varying vec3 vN, vV; varying float vLobe;
        void main(){ vUv = uv; float u = clamp(uAge / ${SECONDS.toFixed(2)}, 0., 1.), a = atan(position.x, position.z);
          vLobe = .5 + .5 * cos(a * ${LOBES}.);
          float lobe = .42 + .58 * pow(vLobe, .7);
          float height = 2.9 * (1. + .22 * sin(a * 3. + 1.7)) * lobe * sin(3.14159 * pow(u, .65)) * (1. - u * .25);
          float v = uv.y, out_ = (.9 + u * 1.6) * v * v;
          float r = 1.2 + 4. * (1. - pow(1. - u, 2.4)) + out_;
          vec3 p = vec3(sin(a) * r, v * height, cos(a) * r);
          // Leaning out more the higher it gets: the normal tips down with it.
          vN = normalize(normalMatrix * vec3(sin(a), -2. * (.9 + u * 1.6) * v / max(height, .4), cos(a)));
          vec4 mv = modelViewMatrix * vec4(p, 1.); vV = -mv.xyz;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uAge; varying vec2 vUv; varying vec3 vN, vV; varying float vLobe;
        void main(){ float u = clamp(uAge / ${SECONDS.toFixed(2)}, 0., 1.);
          vec3 n = normalize(vN), v = normalize(vV);
          float edge = 1. - abs(dot(n, v));
          float lip = smoothstep(.76, .97, vUv.y);
          // Glints where the curve catches the sky, as on any wet surface.
          float glint = pow(max(0., abs(dot(n, normalize(v + vec3(-.45, .75, .2))))), 26.);
          // Ribs of thicker water run up into each lobe.
          float rib = smoothstep(.78, 1., vLobe) * vUv.y;
          vec3 c = mix(vec3(.20, .72, .98), vec3(.72, .95, 1.), clamp(vUv.y * .8 + edge * .5, 0., 1.));
          c = mix(c, vec3(1.), clamp(lip + glint + rib * .5, 0., 1.));
          // The sheet thins and opens into holes as it falls.
          float hole = sin(vUv.x * 151.) * sin(vUv.y * 17. + vUv.x * 43.);
          float torn = smoothstep(u * 1.7 - .9, u * 1.7 - .6, .5 + .5 * hole);
          float alpha = clamp(.16 + edge * .42 + lip * .62 + glint * .8 + rib * .25, 0., .93) * (1. - u * u) * mix(torn, 1., lip);
          gl_FragColor = vec4(c, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.sheet.renderOrder = 4;
    this.sheet.frustumCulled = false;
    this.beads = new InstancedMesh(new SphereGeometry(1, 14, 10), new MeshStandardMaterial({
      color: new Color(0xbdeeff), emissive: new Color(0x2a9fd8), emissiveIntensity: 0.55, roughness: 0.04, metalness: 0.1,
      transparent: true, opacity: 0.86, envMapIntensity: 2.4,
    }), LOBES * BEADS.length);
    this.beads.frustumCulled = false;
    this.beads.renderOrder = 4;
    this.group.add(this.sheet, this.beads);
    this.group.visible = false;
  }

  start(x: number, y: number, z: number): void {
    this.age.value = 0;
    this.group.position.set(x, y, z);
    this.group.visible = true;
    this.place();
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.age.value += dt;
    this.group.visible = this.age.value < SECONDS;
    if (this.group.visible) this.place();
  }

  private place(): void {
    const u = Math.min(1, this.age.value / SECONDS), d = this.dummy;
    let n = 0;
    for (let k = 0; k < LOBES; k++) {
      const a = (k / LOBES) * Math.PI * 2;
      for (const [turn, share, size] of BEADS) {
        // Each bead rides its lobe up, then carries on by itself while the sheet falls back.
        const lift = u < 0.42 ? rise(u) : rise(0.42) + (u - 0.42) * 1.5 - (u - 0.42) ** 2 * 3.4;
        const r = foot(u) + flare(u) + (1 - share) * 0.4 + u * 1.3, at = a + turn;
        const s = size * Math.min(1, u * 7) * (1 - u * u * 0.8);
        d.position.set(Math.sin(at) * r, Math.max(0, tall(a) * lift * share + 0.25), Math.cos(at) * r);
        // Drawn out along the way it flies, round at the top of its arc.
        const stretch = 1 + Math.abs(u - 0.5) * 1.2;
        d.scale.set(s / Math.sqrt(stretch), s * stretch, s / Math.sqrt(stretch));
        d.updateMatrix();
        this.beads.setMatrixAt(n++, d.matrix);
      }
    }
    this.beads.instanceMatrix.needsUpdate = true;
  }
}
