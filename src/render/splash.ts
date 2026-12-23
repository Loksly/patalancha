/** The crown of water a landing throws up: a jagged ring that grows outwards and falls back. */
import { CylinderGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import { clock } from './materials';

const SECONDS = 0.85;

export class Crown {
  readonly mesh: Mesh;
  private readonly age = { value: 9 };

  constructor() {
    const g = new CylinderGeometry(1, 1, 1, 72, 8, true).translate(0, 0.5, 0);
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { uAge: this.age, uTime: clock }, transparent: true, side: DoubleSide, forceSinglePass: true, depthWrite: false,
      vertexShader: `uniform float uAge; varying vec2 vUv;
        void main(){ vUv = uv; float u = uAge / ${SECONDS.toFixed(2)}, a = atan(position.x, position.z);
          float tooth = .55 + .45 * abs(sin(a * 9.)) + .2 * sin(a * 23. + 1.7);
          float height = 4.2 * tooth * sin(3.14159 * pow(u, .65)) * (1. - u * .25);
          float r = 1.3 + 4.4 * (1. - pow(1. - u, 2.4)) + uv.y * uv.y * (.4 + u * 1.6);
          vec3 p = vec3(position.x * r, position.y * height, position.z * r);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform float uAge, uTime; varying vec2 vUv;
        void main(){ float u = uAge / ${SECONDS.toFixed(2)};
          float streak = .5 + .5 * sin(vUv.x * 190. + sin(vUv.x * 61.) * 4.);
          // The sheet tears into drops towards its edge and as it falls.
          if (vUv.y > 1. - u * .75 * streak) discard;
          vec3 c = mix(vec3(.25, .78, 1.), vec3(1.), clamp(vUv.y * 1.3 + streak * .35, 0., 1.));
          gl_FragColor = vec4(c, (1. - u * u) * (.55 + .4 * vUv.y));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  start(x: number, y: number, z: number): void {
    this.age.value = 0;
    this.mesh.position.set(x, y, z);
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    this.age.value += dt;
    this.mesh.visible = this.age.value < SECONDS;
  }
}
