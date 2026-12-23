/** The app icon: the real duck, photographed. Only scripts/icons.mjs loads this. */
import {
  DirectionalLight, HemisphereLight, Mesh, NeutralToneMapping, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { toyMaterial } from '../render/materials';
import { duckGeometry } from '../render/models';
import { BATHROOM, studio } from '../render/stage';

/** `inset`: share of the side the artwork may use. `round`: transparent rounded corners. */
export function drawIcon(size: number, inset: number, round: boolean): string {
  const gl = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  // Rendered large and scaled down: smoother edges than any antialiasing.
  gl.setSize(1024, 1024, false);
  gl.toneMapping = NeutralToneMapping;
  gl.outputColorSpace = SRGBColorSpace;
  const scene = new Scene(), sun = new DirectionalLight(0xfff4d6, 2.4);
  scene.environment = studio(gl, BATHROOM);
  scene.environmentIntensity = 0.5;
  sun.position.set(-3, 6, -4);
  const duck = new Mesh(duckGeometry('classic', 'hero'), toyMaterial());
  duck.rotation.y = -0.65;
  scene.add(sun, new HemisphereLight(0xdff6ff, 0x2a6fb8, 0.7), duck);
  const camera = new PerspectiveCamera(20, 1, 0.1, 50);
  camera.position.set(0, 1.9, -5.4);
  camera.lookAt(0, 0.6, 0);
  gl.render(scene, camera);

  const out = document.createElement('canvas');
  out.width = out.height = size;
  const c = out.getContext('2d')!;
  if (round) { c.beginPath(); c.roundRect(0, 0, size, size, size * 0.22); c.clip(); }
  const sky = c.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, '#8fe3ff');
  sky.addColorStop(0.58, '#35b4f2');
  sky.addColorStop(1, '#1668c9');
  c.fillStyle = sky;
  c.fillRect(0, 0, size, size);
  // Rings on the water under the duck.
  c.lineWidth = size * 0.018;
  for (const [r, a] of [[0.36, 0.55], [0.45, 0.3]] as const) {
    c.strokeStyle = `rgba(255, 255, 255, ${a})`;
    c.beginPath();
    c.ellipse(size / 2, size * (0.5 + 0.26 * inset), size * r * inset, size * r * inset * 0.3, 0, 0, Math.PI * 2);
    c.stroke();
  }
  const side = size * inset * 1.12;
  c.drawImage(gl.domElement, (size - side) / 2, (size - side) / 2, side, side);
  gl.dispose();
  return out.toDataURL('image/png');
}
