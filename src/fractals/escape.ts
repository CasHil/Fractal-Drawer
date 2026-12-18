/**
 * Shared WebGL renderer for escape-time fractals (Mandelbrot and Julia sets),
 * plus the controls both pages share.
 */
import { group, segmented, select, slider, toggle, type Slider } from '../ui'

export type Vec3 = [number, number, number]

export interface Palette {
  id: string
  name: string
  /** Colour far outside the set: the plate the image sits on. */
  field: string
  /** Cyclic gradient the escape bands run through (2 to 6 stops). */
  stops: string[]
  /** Colour of points that never escape. */
  interior: string
}

export const PALETTES: Palette[] = [
  { id: 'cobalt', name: 'Cobalt', field: '#1D3FBB', stops: ['#0B1A5C', '#2F57E0', '#A9C1FF', '#F5F4EF', '#F2B705', '#1D3FBB'], interior: '#0E0F14' },
  { id: 'viridian', name: 'Viridian', field: '#0E7A64', stops: ['#062A22', '#11957A', '#9BE3CC', '#F5F4EF', '#E4472B', '#0E7A64'], interior: '#0E0F14' },
  { id: 'vermilion', name: 'Vermilion', field: '#E4472B', stops: ['#3A0D06', '#F2B705', '#F5F4EF', '#1D3FBB', '#E4472B'], interior: '#16161A' },
  { id: 'plum', name: 'Plum', field: '#8E2A6B', stops: ['#250A1C', '#C2479A', '#F7C6DF', '#F5F4EF', '#0E7A64', '#8E2A6B'], interior: '#0E0F14' },
  { id: 'marigold', name: 'Marigold', field: '#F2B705', stops: ['#16161A', '#8A5D00', '#F5F4EF', '#E4472B', '#F2B705'], interior: '#16161A' },
  { id: 'spectrum', name: 'All five', field: '#16161A', stops: ['#1D3FBB', '#0E7A64', '#F2B705', '#E4472B', '#8E2A6B'], interior: '#0E0F14' },
  { id: 'ink', name: 'Ink on paper', field: '#F5F4EF', stops: ['#F5F4EF', '#16161A'], interior: '#16161A' },
]

export function hexRgb(hex: string): Vec3 {
  const n = parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** Same colour function as the shader, for CPU thumbnails. */
export function paletteColor(p: Palette, t: number): Vec3 {
  const n = p.stops.length
  const x = (((t % 1) + 1) % 1) * n
  const i = Math.floor(x)
  const f = x - i
  const a = hexRgb(p.stops[i % n])
  const b = hexRgb(p.stops[(i + 1) % n])
  const e = f * f * (3 - 2 * f)
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e]
}

/** Blend weight of the band colour over the field, by smooth iteration count. */
export function fieldMix(sn: number): number {
  const u = Math.min(1, Math.max(0, (sn - 2) / 14))
  return u * u * (3 - 2 * u)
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
uniform vec3 u_stops[6];
uniform int u_nstops;
uniform vec3 u_field, u_interior;

vec3 stop(int i) {
  vec3 c = u_stops[0];
  for (int k = 1; k < 6; k++) if (k == i) c = u_stops[k];
  return c;
}

vec3 pal(float t) {
  float n = float(u_nstops);
  float x = fract(t) * n;
  float fi = floor(x);
  int i = int(fi);
  int j = i + 1 >= u_nstops ? 0 : i + 1;
  float f = x - fi;
  return mix(stop(i), stop(j), f * f * (3.0 - 2.0 * f));
}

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
  col = mix(u_field, col, smoothstep(2.0, 16.0, sn));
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
    stops: u('u_stops'), nstops: u('u_nstops'), field: u('u_field'), interior: u('u_interior'),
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
      const stops = new Float32Array(18)
      p.palette.stops.slice(0, 6).forEach((h, i) => stops.set(hexRgb(h), i * 3))
      gl.uniform3fv(U.stops, stops)
      gl.uniform1i(U.nstops, Math.min(6, p.palette.stops.length))
      gl.uniform3fv(U.field, hexRgb(p.palette.field))
      gl.uniform3fv(U.interior, hexRgb(p.palette.interior))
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
export function escapeControls(parent: HTMLElement, onChange: () => void, defaults: { iter: number; palette: string }): EscapeControls {
  const state = { maxIter: defaults.iter, bands: false, density: 0.12, offset: 0, palette: PALETTES.find((p) => p.id === defaults.palette) ?? PALETTES[0], auto: true, cycle: false }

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
