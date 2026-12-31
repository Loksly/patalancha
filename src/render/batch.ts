/** Many different still shapes of one material in a single draw call. */
import { BatchedMesh, Color, Matrix4, type BufferGeometry, type Material } from 'three';
import { writeMatrix, type Placed } from './materials';

export class Batch {
  readonly mesh: BatchedMesh;
  private readonly shapes: number[];
  private n = 0;
  private shown = 0;
  private readonly matrix = new Matrix4();
  private readonly color = new Color();

  /** `capacity` is how many instances may be put between `begin` and `commit`, of any mix of `shapes`. */
  constructor(shapes: readonly BufferGeometry[], material: Material, private readonly capacity: number, shadows = false) {
    const total = (of: (g: BufferGeometry) => number): number => shapes.reduce((n, g) => n + of(g), 0);
    this.mesh = new BatchedMesh(capacity, total((g) => g.getAttribute('position').count), total((g) => g.index!.count), material);
    this.shapes = shapes.map((g) => this.mesh.addGeometry(g));
    for (let i = 0; i < capacity; i++) this.mesh.setVisibleAt(this.mesh.addInstance(this.shapes[0]!), false);
    // From the start, or the first colour would have its shader built all over again in the middle of play.
    if (capacity > 0) this.mesh.setColorAt(0, this.color.setRGB(1, 1, 1));
    this.mesh.frustumCulled = false;
    this.mesh.perObjectFrustumCulled = false;
    this.mesh.sortObjects = false;
    this.mesh.castShadow = this.mesh.receiveShadow = shadows;
    this.mesh.visible = false;
  }

  /** Puts the shapes of one kind, the way a herd does. */
  part(shape: number): Placed {
    return {
      put: (x, y, z, yaw, pitch, roll, s, sy = s, _flash = 0, shade = 1) => {
        writeMatrix(this.matrix.elements, 0, x, y, z, yaw, pitch, roll, s, sy);
        this.add(shape, this.matrix, shade);
      },
    };
  }

  /** One more of a shape, placed by a matrix of the caller's own. */
  add(shape: number, matrix: Matrix4, shade = 1): void {
    if (this.n >= this.capacity) return;
    const i = this.n++;
    this.mesh.setGeometryIdAt(i, this.shapes[shape]!);
    this.mesh.setMatrixAt(i, matrix);
    this.mesh.setColorAt(i, this.color.setRGB(shade, shade, shade));
    this.mesh.setVisibleAt(i, true);
  }

  begin(): void { this.n = 0; }

  commit(): void {
    for (let i = this.n; i < this.shown; i++) this.mesh.setVisibleAt(i, false);
    this.shown = this.n;
    this.mesh.visible = this.n > 0;
  }

  dispose(): void { this.mesh.dispose(); }
}
