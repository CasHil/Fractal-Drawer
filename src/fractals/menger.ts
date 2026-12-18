import { buttons, fmtInt, fmtNum, group, h, readout, select, slider, toggle } from '../ui'
import { linkProgram } from './escape'
import type { Fractal } from './types'

const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform vec3 u_eye;
uniform mat3 u_cam;
uniform int u_level;
uniform int u_cut;
uniform int u_shadows;
uniform vec3 u_colA;
uniform vec3 u_colB;
uniform float u_zoom;

float sdBox(vec3 p, vec3 b) {
  vec3 d = abs(p) - b;
  return min(max(d.x, max(d.y, d.z)), 0.0) + length(max(d, 0.0));
}

// Distance to the Menger sponge (after Inigo Quilez). x = distance, y = cavity (for AO), z = level of the hole hit.
vec3 map(vec3 p) {
  float d = sdBox(p, vec3(1.0));
  vec3 res = vec3(d, 1.0, 0.0);
  float s = 1.0;
  for (int m = 0; m < 7; m++) {
    if (m >= u_level) break;
    vec3 a = mod(p * s, 2.0) - 1.0;
    s *= 3.0;
    vec3 r = abs(1.0 - 3.0 * abs(a));
    float da = max(r.x, r.y);
    float db = max(r.y, r.z);
    float dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.0) / s;
    if (c > d) {
      d = c;
      res = vec3(d, min(res.y, 0.2 * da * db * dc), float(m + 1));
    }
  }
  if (u_cut == 1) {
    // cut away one octant to look inside
    float cutD = -sdBox(p - vec3(1.0, 1.0, 1.0), vec3(1.0));
    if (cutD > res.x) res = vec3(cutD, res.y, -1.0);
  }
  return res;
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.0007, 0.0);
  return normalize(vec3(
    map(p + e.xyy).x - map(p - e.xyy).x,
    map(p + e.yxy).x - map(p - e.yxy).x,
    map(p + e.yyx).x - map(p - e.yyx).x));
}

float softShadow(vec3 ro, vec3 rd) {
  float res = 1.0;
  float t = 0.01;
  for (int i = 0; i < 48; i++) {
    float h = map(ro + rd * t).x;
    res = min(res, 10.0 * h / t);
    t += clamp(h, 0.005, 0.1);
    if (res < 0.001 || t > 4.0) break;
  }
  return clamp(res, 0.0, 1.0);
}

vec3 background(vec3 rd) {
  float t = 0.5 + 0.5 * rd.y;
  return mix(vec3(0.16, 0.012, 0.08), vec3(0.30, 0.03, 0.16), t);
}

void main() {
  vec2 uv = (2.0 * gl_FragCoord.xy - u_res) / u_res.y;
  vec3 rd = normalize(u_cam * vec3(uv, u_zoom));
  vec3 ro = u_eye;

  // intersect bounding box first
  vec3 col = background(rd);
  float t = 0.0;
  vec3 m = vec3(0.0);
  bool hit = false;
  for (int i = 0; i < 220; i++) {
    vec3 h = map(ro + rd * t);
    if (h.x < 0.0004 * t) { m = h; hit = true; break; }
    t += h.x;
    if (t > 20.0) break;
  }
  {
    if (hit) {
      vec3 p = ro + rd * t;
      vec3 n = normalAt(p);
      vec3 light = normalize(vec3(0.6, 0.9, 0.4));
      float dif = clamp(dot(n, light), 0.0, 1.0);
      if (u_shadows == 1 && dif > 0.0) dif *= softShadow(p + n * 0.002, light);
      float occ = clamp(m.y, 0.0, 1.0);
      float lvl = m.z <= 0.0 ? 0.0 : (m.z - 1.0) / max(1.0, float(u_level) - 1.0);
      lvl = u_level <= 1 ? m.z : 0.25 + 0.75 * lvl;
      vec3 base = m.z < 0.0 ? vec3(0.95, 0.55, 0.75) : mix(u_colA, u_colB, clamp(lvl, 0.0, 1.0));
      float sky = 0.5 + 0.5 * n.y;
      float bac = clamp(dot(n, normalize(vec3(-light.x, 0.0, -light.z))), 0.0, 1.0);
      vec3 lin = vec3(0.0);
      lin += 1.25 * dif * vec3(1.1, 1.0, 0.85);
      lin += 0.28 * sky * vec3(0.45, 0.55, 0.9) * occ;
      lin += 0.2 * bac * vec3(0.5, 0.35, 0.6) * occ;
      lin += 0.04 * occ;
      col = base * base * lin;
      float spec = pow(clamp(dot(reflect(rd, n), light), 0.0, 1.0), 24.0);
      col += 0.18 * spec * dif;
      col = mix(col, background(rd), 1.0 - exp(-0.004 * t * t));
    }
  }
  col = pow(col, vec3(0.4545));
  col = clamp(col, 0.0, 1.0);
  // vignette
  vec2 q = gl_FragCoord.xy / u_res;
  col *= 0.55 + 0.45 * pow(16.0 * q.x * q.y * (1.0 - q.x) * (1.0 - q.y), 0.15);
  gl_FragColor = vec4(col, 1.0);
}
`

const MATERIALS: { id: string; name: string; a: [number, number, number]; b: [number, number, number] }[] = [
  { id: 'bone', name: 'Bone', a: [0.97, 0.95, 0.9], b: [0.97, 0.78, 0.35] },
  { id: 'marigold', name: 'Marigold', a: [0.97, 0.78, 0.2], b: [0.95, 0.35, 0.2] },
  { id: 'cobalt', name: 'Cobalt', a: [0.55, 0.68, 1.0], b: [0.2, 0.3, 0.8] },
  { id: 'viridian', name: 'Viridian', a: [0.55, 0.9, 0.78], b: [0.15, 0.55, 0.45] },
  { id: 'paper', name: 'Plain paper', a: [0.96, 0.955, 0.94], b: [0.96, 0.955, 0.94] },
]

export const menger: Fractal = {
  id: 'menger',
  name: 'Menger sponge',
  tagline: 'A cube with zero volume and infinite surface area, in 3D.',
  year: '1926',
  discoverer: 'Karl Menger',
  dimension: '≈ 2.727',
  field: '#8E2A6B',
  onField: '#F5F4EF',
  accent: '#8E2A6B',
  hint: 'Drag to rotate · scroll or pinch to zoom',
  learn: `
<h2>The recipe</h2>
<ol>
  <li>Start with a solid cube.</li>
  <li>Slice it into $3 \\times 3 \\times 3 = 27$ smaller cubes, like a Rubik's cube.</li>
  <li>Remove the cube in the very centre and the six cubes in the middle of each face. That leaves <strong>20</strong> cubes.</li>
  <li>Repeat with each of the 20 cubes, forever.</li>
</ol>
<p>Turn on <em>Cut open a corner</em> to see the tunnels inside. Each face of the sponge is a <strong>Sierpiński carpet</strong>, the square cousin of the Sierpiński triangle.</p>

<h2>Zero volume, infinite surface</h2>
<p>Every step keeps 20 of 27 pieces, so the volume shrinks like</p>
$$V_n = \\left(\\tfrac{20}{27}\\right)^n \\longrightarrow 0.$$
<p>Meanwhile every hole you drill exposes new walls. For a unit cube the surface area after $n$ steps is</p>
$$S_n = 2\\left(\\tfrac{20}{9}\\right)^n + 4\\left(\\tfrac{8}{9}\\right)^n \\longrightarrow \\infty.$$
<p>The finished sponge has no volume at all, yet infinite surface. Compare it to the <a href="#/koch">Koch snowflake</a>, which has finite area and infinite perimeter, one dimension lower.</p>

<h2>Fractal dimension</h2>
<p>The sponge is made of 20 copies of itself, each scaled by $\\tfrac13$. So $3^D = 20$:</p>
$$D = \\frac{\\log 20}{\\log 3} \\approx 2.7268$$
<p>It is more than a surface (2) but less than a solid (3).</p>

<h2>The universal curve</h2>
<p>Austrian mathematician Karl Menger described the sponge in 1926 while trying to pin down what "dimension" means. He proved a remarkable fact: as a topological object the sponge is a curve, and <em>every</em> curve you can imagine, no matter how tangled, can be bent and fitted somewhere inside it without changing its shape. That is why it is called the <strong>universal curve</strong>.</p>

<h2>Build one yourself</h2>
<p>A level-3 sponge needs $20^3 = 8000$ small cubes. In 2014 volunteers around the world folded about a million business cards into level-1 cubes to build several giant level-3 sponges for the <em>MegaMenger</em> project.</p>
`,

  thumbnail(canvas) {
    // Sierpiński carpet (one face of the sponge), drawn in isometric-ish style.
    const ctx = canvas.getContext('2d')!
    const W = canvas.width
    const H = canvas.height
    ctx.fillStyle = '#8E2A6B'
    ctx.fillRect(0, 0, W, H)
    const size = Math.min(W, H) * 0.36
    const cx = W / 2
    const cy = H / 2 + size * 0.05
    const faces: [string, (u: number, v: number) => [number, number]][] = [
      ['#F5F4EF', (u, v) => [cx + (u - v) * size * 0.866, cy - size + (u + v) * size * 0.5]],
      ['#F2C94C', (u, v) => [cx - size * 0.866 + u * size * 0.866, cy - size * 0.5 + u * size * 0.5 + v * size]],
      ['#D9A21C', (u, v) => [cx + u * size * 0.866, cy + u * -size * 0.5 + v * size]],
    ]
    for (const [color, f] of faces) {
      ctx.fillStyle = color
      const rec = (u: number, v: number, s: number, d: number) => {
        if (d === 0) {
          const pts = [f(u, v), f(u + s, v), f(u + s, v + s), f(u, v + s)]
          ctx.beginPath()
          pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
          ctx.fill()
          return
        }
        const t = s / 3
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (!(i === 1 && j === 1)) rec(u + i * t, v + j * t, t, d - 1)
      }
      rec(0, 0, 1, 3)
    }
  },

  mount({ stage, controls, stats, setExport, setReset }) {
    const canvas = h('canvas', { class: 'main' })
    stage.append(canvas)
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false })
    if (!gl) {
      stage.append(h('div', { class: 'error' }, 'This explorer needs WebGL, which your browser has turned off.'))
      return () => {}
    }
    const prog = linkProgram(gl, VERT, FRAG)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const u = (n: string) => gl.getUniformLocation(prog, n)
    const U = { res: u('u_res'), eye: u('u_eye'), cam: u('u_cam'), level: u('u_level'), cut: u('u_cut'), shadows: u('u_shadows'), a: u('u_colA'), b: u('u_colB'), zoom: u('u_zoom') }

    const HOME = { yaw: 0.65, pitch: 0.45, dist: 4.6 }
    const state = { level: 3, cut: false, shadows: true, spin: true, material: MATERIALS[0], ...HOME }
    let interacting = false
    let dirty = true
    let raf = 0
    let last = 0
    let idleTimer = 0

    const frame = (now: number) => {
      const dt = last ? Math.min(50, now - last) : 16
      last = now
      if (state.spin && !interacting) {
        state.yaw += dt * 0.00018
        dirty = true
      }
      if (dirty) {
        render()
        dirty = false
      }
      raf = requestAnimationFrame(frame)
    }

    let quality = 1
    function render() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      // Render at lower resolution while moving, full resolution when still.
      const moving = interacting || state.spin
      const k = (moving ? 0.6 : 1) * quality
      const w = Math.max(1, Math.round(stage.clientWidth * dpr * k))
      const hh = Math.max(1, Math.round(stage.clientHeight * dpr * k))
      if (canvas.width !== w || canvas.height !== hh) {
        canvas.width = w
        canvas.height = hh
      }
      const { yaw, pitch, dist } = state
      const eye: [number, number, number] = [dist * Math.cos(pitch) * Math.sin(yaw), dist * Math.sin(pitch), dist * Math.cos(pitch) * Math.cos(yaw)]
      // camera basis looking at origin
      const f = norm([-eye[0], -eye[1], -eye[2]])
      const r = norm(cross(f, [0, 1, 0]))
      const up = cross(r, f)
      gl!.viewport(0, 0, w, hh)
      gl!.useProgram(prog)
      gl!.uniform2f(U.res, w, hh)
      gl!.uniform3fv(U.eye, eye)
      gl!.uniformMatrix3fv(U.cam, false, [...r, ...up, ...f])
      gl!.uniform1i(U.level, state.level)
      gl!.uniform1i(U.cut, state.cut ? 1 : 0)
      gl!.uniform1i(U.shadows, state.shadows ? 1 : 0)
      gl!.uniform3fv(U.a, state.material.a)
      gl!.uniform3fv(U.b, state.material.b)
      gl!.uniform1f(U.zoom, 2.0)
      const t0 = performance.now()
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
      // crude adaptive quality: if frames are slow, render fewer pixels
      if (moving) {
        gl!.finish()
        const ms = performance.now() - t0
        if (ms > 40 && quality > 0.4) quality *= 0.85
        else if (ms < 14 && quality < 1) quality = Math.min(1, quality * 1.1)
      }
    }

    // ---- orbit interaction ----
    const pointers = new Map<number, { x: number; y: number }>()
    const markInteract = () => {
      interacting = true
      dirty = true
      clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => {
        interacting = false
        dirty = true
      }, 200)
    }
    const onDown = (e: PointerEvent) => {
      if ((e.target as Element).closest('button, .no-pan')) return
      stage.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      stage.classList.add('grabbing')
    }
    const onMove = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId)
      if (!p) return
      if (pointers.size === 1) {
        state.yaw -= (e.clientX - p.x) * 0.008
        state.pitch = Math.max(-1.5, Math.min(1.5, state.pitch + (e.clientY - p.y) * 0.008))
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const before = Math.hypot(a.x - b.x, a.y - b.y)
        p.x = e.clientX
        p.y = e.clientY
        const after = Math.hypot(a.x - b.x, a.y - b.y)
        state.dist = clamp(state.dist * (before / Math.max(1, after)), 1.0, 12)
      }
      p.x = e.clientX
      p.y = e.clientY
      markInteract()
    }
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      if (!pointers.size) stage.classList.remove('grabbing')
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      state.dist = clamp(state.dist * Math.exp(e.deltaY * 0.0012), 1.0, 12)
      markInteract()
    }
    stage.style.touchAction = 'none'
    stage.addEventListener('pointerdown', onDown)
    stage.addEventListener('pointermove', onMove)
    stage.addEventListener('pointerup', onUp)
    stage.addEventListener('pointercancel', onUp)
    stage.addEventListener('wheel', onWheel, { passive: false })
    const ro = new ResizeObserver(() => (dirty = true))
    ro.observe(stage)
    raf = requestAnimationFrame(frame)

    // ---- controls ----
    const g = group(controls, 'Build')
    slider(g, { label: 'Level', min: 0, max: 6, step: 1, value: state.level }, (v) => {
      state.level = v
      dirty = true
      updateStats()
    })
    const gv = group(controls, 'View')
    toggle(gv, 'Cut open a corner', false, (v) => {
      state.cut = v
      dirty = true
    })
    const spinT = toggle(gv, 'Spin slowly', true, (v) => {
      state.spin = v
      dirty = true
    })
    toggle(gv, 'Soft shadows (turn off if slow)', true, (v) => {
      state.shadows = v
      dirty = true
    })
    select(gv, 'Material', MATERIALS.map((m) => ({ value: m.id, label: m.name })), state.material.id, (v) => {
      state.material = MATERIALS.find((m) => m.id === v) ?? MATERIALS[0]
      dirty = true
    })
    buttons(gv, [
      {
        label: 'Look straight at a face',
        onClick: () => {
          state.yaw = 0
          state.pitch = 0
          state.dist = 3.6
          spinT.set(false, false)
          dirty = true
        },
      },
      {
        label: 'Fly inside',
        onClick: () => {
          state.yaw = 0
          state.pitch = 0
          state.dist = 1.0
          state.cut = false
          spinT.set(false, false)
          dirty = true
        },
      },
    ])

    const show = readout(stats)
    const table = h('table', { class: 'levels' })
    stats.append(table)
    function updateStats() {
      const n = state.level
      show([
        ['Level', String(n)],
        ['Cubes', `20<sup>${n}</sup> = ${fmtInt(20 ** n)}`],
        ['Cubes removed', fmtInt(27 ** n - 20 ** n)],
        ['Cube side', `(⅓)<sup>${n}</sup> = ${fmtNum(1 / 3 ** n, 4)}`],
      ])
      table.innerHTML =
        `<thead><tr><th>Level</th><th>Volume</th><th>Surface</th></tr></thead><tbody>` +
        Array.from({ length: 7 }, (_, i) => {
          const V = (20 / 27) ** i
          const S = 2 * (20 / 9) ** i + 4 * (8 / 9) ** i
          return `<tr${i === n ? ' class="current"' : ''}><td>${i}</td><td>${fmtNum(V, 4)}</td><td>${fmtNum(S, 4)}</td></tr>`
        }).join('') +
        `</tbody><tfoot><tr><td>∞</td><td>0</td><td>∞</td></tr></tfoot><caption>For a cube with side 1 (volume 1, surface 6).</caption>`
    }
    updateStats()

    setExport(() => {
      render()
      return canvas
    })
    setReset(() => {
      Object.assign(state, HOME)
      dirty = true
    })

    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(idleTimer)
      ro.disconnect()
      stage.removeEventListener('pointerdown', onDown)
      stage.removeEventListener('pointermove', onMove)
      stage.removeEventListener('pointerup', onUp)
      stage.removeEventListener('pointercancel', onUp)
      stage.removeEventListener('wheel', onWheel)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  },
}

type V3 = [number, number, number]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
