export interface FramebufferHandle {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  width: number;
  height: number;
}

export class FramebufferPool {
  private gl: WebGL2RenderingContext;
  private free = new Map<string, FramebufferHandle[]>();
  private inUse = new Set<FramebufferHandle>();

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
  }

  private key(w: number, h: number): string {
    return `${w}x${h}`;
  }

  acquire(width: number, height: number): FramebufferHandle {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const k = this.key(w, h);
    const bucket = this.free.get(k);
    if (bucket && bucket.length > 0) {
      const handle = bucket.pop()!;
      this.inUse.add(handle);
      return handle;
    }

    const gl = this.gl;
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) {
      throw new Error(`Failed to allocate FBO (${w}x${h})`);
    }

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const handle: FramebufferHandle = { fbo, tex, width: w, height: h };
    this.inUse.add(handle);
    return handle;
  }

  release(handle: FramebufferHandle | null | undefined): void {
    if (!handle || !this.inUse.has(handle)) return;
    this.inUse.delete(handle);
    const k = this.key(handle.width, handle.height);
    let bucket = this.free.get(k);
    if (!bucket) {
      bucket = [];
      this.free.set(k, bucket);
    }
    bucket.push(handle);
  }

  clearHandle(handle: FramebufferHandle, r = 0, g = 0, b = 0, a = 0): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, handle.fbo);
    gl.viewport(0, 0, handle.width, handle.height);
    gl.clearColor(r, g, b, a);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  pruneExcept(width: number, height: number): void {
    const targetKey = this.key(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
    for (const [k, list] of this.free.entries()) {
      if (k !== targetKey) {
        for (const h of list) {
          this.gl.deleteFramebuffer(h.fbo);
          this.gl.deleteTexture(h.tex);
        }
        this.free.delete(k);
      }
    }
  }

  disposeAll(): void {
    for (const list of this.free.values()) {
      for (const h of list) {
        this.gl.deleteFramebuffer(h.fbo);
        this.gl.deleteTexture(h.tex);
      }
    }
    this.free.clear();
    for (const h of this.inUse) {
      this.gl.deleteFramebuffer(h.fbo);
      this.gl.deleteTexture(h.tex);
    }
    this.inUse.clear();
  }
}
