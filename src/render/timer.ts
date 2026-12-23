/** GPU time of a frame, where the driver offers timer queries; vsync hides it from frame intervals. */
export class GpuTimer {
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private readonly pending: WebGLQuery[] = [];
  private active: WebGLQuery | null = null;
  /** Milliseconds of the latest measured frame, or 0 when unknown. */
  ms = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  begin(): void {
    if (!this.ext || this.pending.length > 3) return;
    this.active = this.gl.createQuery();
    if (this.active) this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.active);
  }

  end(): void {
    const gl = this.gl;
    if (!this.ext) return;
    if (this.active) {
      gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.pending.push(this.active);
      this.active = null;
    }
    const oldest = this.pending[0];
    if (!oldest || !gl.getQueryParameter(oldest, gl.QUERY_RESULT_AVAILABLE)) return;
    if (!gl.getParameter(this.ext.GPU_DISJOINT_EXT)) this.ms = (gl.getQueryParameter(oldest, gl.QUERY_RESULT) as number) / 1e6;
    gl.deleteQuery(oldest);
    this.pending.shift();
  }
}
