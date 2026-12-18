/**
 * Shared WebGL renderer for escape-time fractals (Mandelbrot and Julia sets),
 * plus the controls both pages share.
 */
import { group, segmented, select, slider, toggle, type Slider } from '../ui'

export type Vec3 = [number, number, number]

export interface Palette {
  id: string
  name: string
  /** Cosine gradient: colour(t) = a + b·cos(2π(c·t + d)) */
  a: Vec3
  b: Vec3
  c: Vec3
  d: Vec3
  interior: Vec3
}

export const PALETTES: Palette[] = [
  { id: 'nebula', name: 'Nebula', a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1, 1, 1], d: [0.0, 0.1, 0.2], interior: [0.02, 0.02, 0.06] },
  { id: 'ocean', name: 'Deep ocean', a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1.0, 0.7, 0.4], d: [0.0, 0.15, 0.2], interior: [0.0, 0.02, 0.05] },
  { id: 'ember', name: 'Ember', a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1.0, 1.0, 0.5], d: [0.8, 0.9, 0.3], interior: [0.03, 0.01, 0.0] },
  { id: 'rainbow', name: 'Rainbow', a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1, 1, 1], d: [0.0, 0.33, 0.67], interior: [0, 0, 0] },
  { id: 'candy', name: 'Candy', a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [2.0, 1.0, 0.0], d: [0.5, 0.2, 0.25], interior: [0.05, 0.0, 0.05] },
  { id: 'moss', name: 'Moss & gold', a: [0.8, 0.5, 0.4], b: [0.2, 0.4, 0.2], c: [2.0, 1.0, 1.0], d: [0.0, 0.25, 0.25], interior: [0.02, 0.03, 0.01] },
  { id: 'mono', name: 'Ink', a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1, 1, 1], d: [0, 0, 0], interior: [0, 0, 0] },
]

export function paletteColor(p: Palette, t: number): Vec3 {
  const f = (i: 0 | 1 | 2) => p.a[i] + p.b[i] * Math.cos(2 * Math.PI * (p.c[i] * t + p.d[i]))
  return [f(0), f(1), f(2)]
}

const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform vec2 u_center;
uniform float u_scale;       // complex units per device pixel
uniform int u_maxIter;
uniform int u_mode;          // 0 = Mandelbrot, 1 = Julia
uniform vec2 u_c;
uniform int u_bands;         // 1 = show integer iteration bands
uniform float u_density;
uniform float u_offset;
uniform vec3 u_pa, u_pb, u_pc, u_pd, u_interior;

vec3 pal(float t) { return u_pa + u_pb * cos(6.2831853 * (u_pc * t + u_pd)); }

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) * u_scale + u_center;
  vec2 z = u_mode == 0 ? vec2(0.0) : p;
  vec2 c = u_mode == 0 ? p : u_c;

  // Skip the main cardioid and period-2 bulb of the Mandelbrot set (they never escape).
  if (u_mode == 0) {
    float q = (c.x - 0.25) * (c.x - 0.25) + c.y * c.y;
    if (q * (q + (c.x - 0.25)) <= 0.25 * c.y * c.y || (c.x + 1.0) * (c.x + 1.0) + c.y * c.y <= 0.0625) {
      gl_FragColor = vec4(u_interior, 1.0);
      return;
    }
  }

  float n = 0.0;
  float r2 = 0.0;
  bool escaped = false;
  for (int i = 0; i < 6000; i++) {
    if (i >= u_maxIter) break;
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
    r2 = dot(z, z);
    if (r2 > 256.0) { escaped = true; break; }
    n += 1.0;
  }
  if (!escaped) { gl_FragColor = vec4(u_interior, 1.0); return; }

  // Smooth (continuous) iteration count.
  float sn = n - log2(log2(r2)) + 4.0;
  if (u_bands == 1) sn = floor(sn);
  vec3 col = pal(sqrt(max(sn, 0.0)) * u_density + u_offset);
  // A gentle glow near the set boundary.
  col *= mix(0.06, 1.0, smoothstep(1.5, 16.0, sn));
  gl_FragColor = vec4(col, 1.0);
}
`

export interface EscapeParams {
  cx: number
  cy: number
  /** complex units per CSS pixel */
  scale: number
  maxIter: number
  mode: 0 | 1
  c: [number, number]
  bands: boolean
  density: number
  offset: number
  palette: Palette
}

export interface EscapeRenderer {
  render(p: EscapeParams, pixelRatio?: number): void
  dispose(): void
  ok: boolean
}

export function createEscapeRenderer(canvas: HTMLCanvasElement): EscapeRenderer {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false })
  if (!gl) return { ok: false, render() {}, dispose() {} }
  const prog = link(gl, VERT, FRAG)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'a_pos')
  const u = (n: string) => gl.getUniformLocation(prog, n)
  const U = {
    res: u('u_res'), center: u('u_center'), scale: u('u_scale'), maxIter: u('u_maxIter'), mode: u('u_mode'), c: u('u_c'),
    bands: u('u_bands'), density: u('u_density'), offset: u('u_offset'),
    pa: u('u_pa'), pb: u('u_pb'), pc: u('u_pc'), pd: u('u_pd'), interior: u('u_interior'),
  }
  return {
    ok: true,
    render(p, pixelRatio = window.devicePixelRatio || 1) {
      // A lower pixelRatio renders fewer pixels (used while the user is dragging); CSS stretches it.
      const cssW = canvas.clientWidth || canvas.width
      const cssH = canvas.clientHeight || canvas.height
      const w = Math.max(1, Math.round(cssW * pixelRatio))
      const hh = Math.max(1, Math.round(cssH * pixelRatio))
      if (canvas.width !== w || canvas.height !== hh) {
        canvas.width = w
        canvas.height = hh
      }
      gl.viewport(0, 0, w, hh)
      gl.useProgram(prog)
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
      gl.uniform2f(U.res, w, hh)
      gl.uniform2f(U.center, p.cx, p.cy)
      gl.uniform1f(U.scale, (p.scale * cssW) / w)
      gl.uniform1i(U.maxIter, p.maxIter)
      gl.uniform1i(U.mode, p.mode)
      gl.uniform2f(U.c, p.c[0], p.c[1])
      gl.uniform1i(U.bands, p.bands ? 1 : 0)
      gl.uniform1f(U.density, p.density)
      gl.uniform1f(U.offset, p.offset)
      gl.uniform3fv(U.pa, p.palette.a)
      gl.uniform3fv(U.pb, p.palette.b)
      gl.uniform3fv(U.pc, p.palette.c)
      gl.uniform3fv(U.pd, p.palette.d)
      gl.uniform3fv(U.interior, p.palette.interior)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

function link(gl: WebGLRenderingContext, vs: string, fs: string): WebGLProgram {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader error')
    return s
  }
  const p = gl.createProgram()!
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs))
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs))
  gl.bindAttribLocation(p, 0, 'a_pos')
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link error')
  return p
}

export { link as linkProgram }

/** Escape-time iteration on the CPU (for readouts, thumbnails and orbit drawing). */
export function iterate(z0x: number, z0y: number, cx: number, cy: number, max: number, orbit?: number[]): number {
  let x = z0x
  let y = z0y
  for (let i = 0; i < max; i++) {
    const nx = x * x - y * y + cx
    y = 2 * x * y + cy
    x = nx
    if (orbit) orbit.push(x, y)
    if (x * x + y * y > 4) return i + 1
  }
  return -1
}

export interface EscapeControls {
  iter: Slider
  autoIter: () => boolean
  params: () => Pick<EscapeParams, 'maxIter' | 'bands' | 'density' | 'offset' | 'palette'>
  dispose(): void
}

/** Iterations, colours and colour animation controls, shared by Mandelbrot and Julia. */
export function escapeControls(parent: HTMLElement, onChange: () => void, defaults: { iter: number }): EscapeControls {
  const state = { maxIter: defaults.iter, bands: false, density: 0.12, offset: 0, palette: PALETTES[0], auto: true, cycle: false }

  const g = group(parent, 'Detail')
  const iter = slider(g, { label: 'Max iterations', min: 20, max: 3000, step: 10, value: state.maxIter, hint: 'How many times $z \\mapsto z^2 + c$ is applied before we decide a point "stays bounded".' }, (v) => {
    state.maxIter = v
    state.auto = false
    autoT.set(false)
    onChange()
  })
  const autoT = toggle(g, 'Raise iterations automatically when zooming', true, (v) => {
    state.auto = v
    onChange()
  })

  const c = group(parent, 'Colour')
  select(c, 'Palette', PALETTES.map((p) => ({ value: p.id, label: p.name })), state.palette.id, (v) => {
    state.palette = PALETTES.find((p) => p.id === v) ?? PALETTES[0]
    onChange()
  })
  segmented(c, 'Shading', [{ value: 'smooth', label: 'Smooth' }, { value: 'bands', label: 'Iteration bands' }], 'smooth', (v) => {
    state.bands = v === 'bands'
    onChange()
  })
  slider(c, { label: 'Colour density', min: 0.02, max: 0.6, step: 0.01, value: state.density, format: (v) => v.toFixed(2) }, (v) => {
    state.density = v
    onChange()
  })
  const offset = slider(c, { label: 'Colour shift', min: 0, max: 1, step: 0.005, value: 0, format: (v) => v.toFixed(2) }, (v) => {
    state.offset = v
    onChange()
  })
  let raf = 0
  let last = 0
  const tick = (t: number) => {
    if (last) state.offset = (state.offset + (t - last) * 0.00008) % 1
    last = t
    offset.set(state.offset)
    onChange()
    raf = requestAnimationFrame(tick)
  }
  toggle(c, 'Cycle colours', false, (v) => {
    cancelAnimationFrame(raf)
    last = 0
    if (v) raf = requestAnimationFrame(tick)
  })

  return {
    iter,
    autoIter: () => state.auto,
    params: () => ({ maxIter: state.maxIter, bands: state.bands, density: state.density, offset: state.offset, palette: state.palette }),
    dispose: () => cancelAnimationFrame(raf),
  }
}

/** Suggested iteration count for a zoom level (scale = complex units per CSS pixel at ~800px). */
export function autoIterations(scale: number, base: number): number {
  const zoom = Math.max(1, 0.005 / scale)
  return Math.min(3000, Math.round(base + 60 * Math.log2(zoom) + 4 * Math.pow(Math.log2(zoom), 2)))
}
