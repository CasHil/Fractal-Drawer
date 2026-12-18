import { autoSize, buttons, fmtInt, fmtNum, group, h, readout, segmented, slider, toggle } from '../ui'
import { PanZoom, type View } from '../panzoom'
import type { Fractal } from './types'

const S3 = Math.sqrt(3)
// Equilateral triangle with side 2, centroid at the origin.
const TRI: [number, number][] = [
  [-1, -S3 / 3],
  [1, -S3 / 3],
  [0, (2 * S3) / 3],
]
const HOME_FIT = { cx: 0, cy: S3 / 6, w: 2.3, h: 2.05 }
const UNLIMITED = 13

type Mode = 'subdivide' | 'chaos' | 'pascal'

export const sierpinski: Fractal = {
  id: 'sierpinski',
  name: 'Sierpiński triangle',
  tagline: 'Cut a triangle into four, throw away the middle, repeat forever.',
  year: '1915',
  discoverer: 'Wacław Sierpiński',
  dimension: '≈ 1.585',
  accent: '#ffd166',
  hint: 'Drag to pan · scroll or pinch to zoom: the same triangle keeps appearing',
  learn: `
<h2>The recipe</h2>
<ol>
  <li>Start with a solid triangle.</li>
  <li>Connect the midpoints of its three sides. This splits it into four smaller triangles.</li>
  <li>Remove the middle one.</li>
  <li>Repeat steps 2 and 3 on each of the three triangles that are left, forever.</li>
</ol>
<p>Use the <em>Depth</em> slider to watch it happen one step at a time. Then zoom in: every corner holds an exact copy of the whole triangle at half the size. This is <strong>self-similarity</strong>, the signature of a fractal.</p>

<h2>By the numbers</h2>
<p>After $n$ steps there are $3^n$ triangles, each with sides $\\left(\\tfrac12\\right)^n$ as long as the original. Each step keeps $\\tfrac34$ of the remaining area, so the area left is</p>
$$A_n = \\left(\\tfrac{3}{4}\\right)^n A_0 \\;\\longrightarrow\\; 0.$$
<p>The finished triangle has <strong>zero area</strong>, yet it still contains infinitely many points and its outline has infinite length. It is too thin to be a surface but too rich to be a curve.</p>

<h2>Fractal dimension</h2>
<p>Scale a line by $\\tfrac12$ and you need 2 copies to rebuild it. A square needs 4 (that is $2^2$), and a cube needs 8 ($2^3$). The exponent is the dimension. The Sierpiński triangle needs <strong>3</strong> half-size copies, so its dimension $D$ satisfies $2^D = 3$:</p>
$$D = \\frac{\\log 3}{\\log 2} \\approx 1.585$$
<p>It sits somewhere between a line (1) and a plane (2).</p>

<h2>The chaos game</h2>
<p>Switch to <em>Chaos game</em> mode. Here is the surprising part: pick any starting point, then repeatedly choose one of the three corners at random and jump <strong>halfway</strong> towards it. Plot every point. Out of pure randomness, the Sierpiński triangle appears. Press <em>One step</em> a few times to see exactly what happens.</p>
<p>It works because each jump is one of three "shrink by half towards a corner" maps, and the Sierpiński triangle is the only shape that those three maps turn back into itself. Try other shapes and jump ratios: a pentagon with ratio $0.618$ (the golden ratio!) makes a pentaflake.</p>

<h2>Hidden in Pascal's triangle</h2>
<p>In <em>Pascal</em> mode each number is the sum of the two above it. Colour the odd numbers and hide the even ones, and the Sierpiński triangle appears again. With $2^k$ rows there are exactly $3^k$ odd numbers. Try other moduli for more patterns.</p>

<h2>A bit of history</h2>
<p>Polish mathematician Wacław Sierpiński described it in 1915, but the pattern is much older: it decorates floors in Italian churches built in the 13th century by the Cosmati family of stonemasons.</p>
`,

  thumbnail(canvas) {
    const ctx = canvas.getContext('2d')!
    const W = canvas.width
    const H = canvas.height
    ctx.fillStyle = '#0b0d17'
    ctx.fillRect(0, 0, W, H)
    const s = Math.min(W / 2.3, H / 2.05)
    const X = (x: number) => W / 2 + x * s
    const Y = (y: number) => H / 2 - (y - S3 / 6) * s
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#ffd166')
    g.addColorStop(1, '#ff6b9a')
    ctx.fillStyle = g
    ctx.beginPath()
    subdivide(TRI[0], TRI[1], TRI[2], 6, (a, b, c) => {
      ctx.moveTo(X(a[0]), Y(a[1]))
      ctx.lineTo(X(b[0]), Y(b[1]))
      ctx.lineTo(X(c[0]), Y(c[1]))
      ctx.closePath()
    })
    ctx.fill()
  },

  mount({ stage, controls, stats, setExport, setReset }) {
    const canvas = h('canvas', { class: 'main' })
    stage.append(canvas)
    const ctx = canvas.getContext('2d')!
    let W = 1
    let H = 1
    let dpr = 1

    const state = {
      mode: 'subdivide' as Mode,
      depth: 5,
      showOutline: true,
      // chaos game
      n: 3,
      ratio: 0.5,
      noRepeat: false,
      speed: 300,
      running: true,
      // pascal
      rows: 16,
      mod: 2,
    }

    const homeView = (): View => ({ cx: HOME_FIT.cx, cy: HOME_FIT.cy, scale: Math.max(HOME_FIT.w / W, HOME_FIT.h / H) })
    const pz = new PanZoom(stage, {
      view: { cx: 0, cy: 0, scale: 0.01 },
      minScale: 1e-13,
      maxScale: 0.05,
      onChange: () => requestDraw(),
    })

    let first = true
    const offResize = autoSize(canvas, stage, (w, hh, d) => {
      W = w
      H = hh
      dpr = d
      if (first) {
        pz.view = homeView()
        first = false
      }
      requestDraw()
    })

    let pending = 0
    function requestDraw() {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(drawNow)
    }

    const sx = (x: number) => (x - pz.view.cx) / pz.view.scale + W / 2
    const sy = (y: number) => -(y - pz.view.cy) / pz.view.scale + H / 2

    function background() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = '#0b0d17'
      ctx.fillRect(0, 0, W, H)
    }

    function gradient() {
      const g = ctx.createLinearGradient(sx(-1), sy(1.15), sx(1), sy(-0.58))
      g.addColorStop(0, '#ffd166')
      g.addColorStop(0.5, '#ff8a6b')
      g.addColorStop(1, '#ff5fa2')
      return g
    }

    // ---- Subdivision -------------------------------------------------------
    let drawnTriangles = 0
    function drawSubdivide() {
      background()
      // the original triangle, faintly, so the removed holes are visible
      ctx.fillStyle = 'rgba(255,255,255,0.045)'
      ctx.beginPath()
      ctx.moveTo(sx(TRI[0][0]), sy(TRI[0][1]))
      ctx.lineTo(sx(TRI[1][0]), sy(TRI[1][1]))
      ctx.lineTo(sx(TRI[2][0]), sy(TRI[2][1]))
      ctx.fill()

      const maxDepth = state.depth >= UNLIMITED ? 60 : state.depth
      drawnTriangles = 0
      ctx.fillStyle = gradient()
      ctx.beginPath()
      const rec = (a: [number, number], b: [number, number], c: [number, number], d: number) => {
        const ax = sx(a[0]), ay = sy(a[1]), bx = sx(b[0]), by = sy(b[1]), cx = sx(c[0]), cy = sy(c[1])
        const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx)
        const minY = Math.min(ay, by, cy), maxY = Math.max(ay, by, cy)
        if (maxX < 0 || minX > W || maxY < 0 || minY > H) return
        if (d === 0 || maxX - minX < 1.5) {
          ctx.moveTo(ax, ay)
          ctx.lineTo(bx, by)
          ctx.lineTo(cx, cy)
          ctx.closePath()
          drawnTriangles++
          return
        }
        const ab: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        const bc: [number, number] = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]
        const ca: [number, number] = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2]
        rec(a, ab, ca, d - 1)
        rec(ab, b, bc, d - 1)
        rec(ca, bc, c, d - 1)
      }
      rec(TRI[0], TRI[1], TRI[2], maxDepth)
      ctx.fill()
      if (state.showOutline && state.depth < 9 && pz.view.scale > 0.0005) {
        ctx.strokeStyle = 'rgba(11,13,23,0.55)'
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }

    // ---- Chaos game ------------------------------------------------------
    const MAX_POINTS = 400_000
    let pts = new Float32Array(MAX_POINTS * 2)
    let ptsV = new Uint8Array(MAX_POINTS)
    let count = 0
    let cur: [number, number] = [0.13, 0.21]
    let lastVertex = -1
    let lastStep: { from: [number, number]; v: number; to: [number, number] } | null = null
    let chaosRaf = 0

    const vertices = (): [number, number][] => {
      if (state.n === 3) return TRI
      const out: [number, number][] = []
      const R = 1.15
      for (let i = 0; i < state.n; i++) {
        const a = Math.PI / 2 + (i * 2 * Math.PI) / state.n
        out.push([R * Math.cos(a), R * Math.sin(a) + S3 / 6 - (state.n % 2 ? 0.08 : 0)])
      }
      return out
    }
    const vColors = ['#ffd166', '#ff5fa2', '#7cf3ff', '#9dff8a', '#b77bff', '#ff9f5a', '#5ab0ff', '#ffffff']

    function resetChaos() {
      count = 0
      lastVertex = -1
      lastStep = null
      cur = [0.13, 0.21]
      requestDraw()
      updateStats()
    }

    function step(): void {
      const vs = vertices()
      let v = Math.floor(Math.random() * vs.length)
      if (state.noRepeat && vs.length > 1) while (v === lastVertex) v = Math.floor(Math.random() * vs.length)
      const from: [number, number] = [cur[0], cur[1]]
      cur = [cur[0] + (vs[v][0] - cur[0]) * state.ratio, cur[1] + (vs[v][1] - cur[1]) * state.ratio]
      lastVertex = v
      lastStep = { from, v, to: [cur[0], cur[1]] }
      if (count < MAX_POINTS) {
        pts[count * 2] = cur[0]
        pts[count * 2 + 1] = cur[1]
        ptsV[count] = v
        count++
      }
    }

    let chaosTimer = 0
    function stopChaos() {
      cancelAnimationFrame(chaosRaf)
      clearTimeout(chaosTimer)
    }
    function chaosLoop() {
      stopChaos()
      if (state.mode !== 'chaos' || !state.running || count >= MAX_POINTS) return
      // The first few dozen points are played slowly so you can follow each jump.
      const slow = count < 40
      const n = slow ? 1 : state.speed
      for (let i = 0; i < n; i++) step()
      drawNow()
      if (slow) chaosTimer = window.setTimeout(chaosLoop, 180)
      else chaosRaf = requestAnimationFrame(chaosLoop)
    }

    const rgb = vColors.map((c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)])
    function drawChaos() {
      background()
      const vs = vertices()
      // polygon outline
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'
      ctx.lineWidth = 1
      ctx.beginPath()
      vs.forEach((v, i) => (i ? ctx.lineTo(sx(v[0]), sy(v[1])) : ctx.moveTo(sx(v[0]), sy(v[1]))))
      ctx.closePath()
      ctx.stroke()

      if (count > 2000) {
        const Wd = Math.round(W * dpr)
        const Hd = Math.round(H * dpr)
        const img = ctx.createImageData(Wd, Hd)
        const d = img.data
        new Uint32Array(d.buffer).fill(0xff170d0b) // background #0b0d17 (little-endian RGBA)
        const alpha = Math.max(0.25, Math.min(1, 60000 / count))
        for (let i = 0; i < count; i++) {
          const x = Math.round(sx(pts[i * 2]) * dpr)
          const y = Math.round(sy(pts[i * 2 + 1]) * dpr)
          if (x < 0 || y < 0 || x >= Wd || y >= Hd) continue
          const o = (y * Wd + x) * 4
          const c = rgb[ptsV[i]]
          d[o] += (c[0] - d[o]) * alpha
          d[o + 1] += (c[1] - d[o + 1]) * alpha
          d[o + 2] += (c[2] - d[o + 2]) * alpha
        }
        ctx.putImageData(img, 0, 0)
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      } else {
        const r = count < 200 ? 3 : 1.4
        for (let i = 0; i < count; i++) {
          ctx.fillStyle = vColors[ptsV[i]]
          ctx.beginPath()
          ctx.arc(sx(pts[i * 2]), sy(pts[i * 2 + 1]), r, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // vertices
      vs.forEach((v, i) => {
        ctx.fillStyle = vColors[i]
        ctx.beginPath()
        ctx.arc(sx(v[0]), sy(v[1]), 7, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#0b0d17'
        ctx.font = '600 10px Inter Variable, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), sx(v[0]), sy(v[1]) + 0.5)
      })

      if (lastStep && (count <= 40 || !state.running)) {
        const { from, v, to } = lastStep
        ctx.setLineDash([5, 5])
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(sx(from[0]), sy(from[1]))
        ctx.lineTo(sx(vs[v][0]), sy(vs[v][1]))
        ctx.stroke()
        ctx.setLineDash([])
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(sx(from[0]), sy(from[1]), 5, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.arc(sx(to[0]), sy(to[1]), 5, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // ---- Pascal's triangle -----------------------------------------------
    let oddCount = 0
    function drawPascal() {
      background()
      const N = state.rows
      const m = state.mod
      const cell = Math.min((W - 40) / N, (H - 40) / (N * 0.866))
      const top = (H - cell * N * 0.866) / 2
      const showNumbers = N <= 16 && cell > 22
      const showMod = !showNumbers && N <= 32 && cell > 12
      let row = new Array<number>(1).fill(1)
      let big: bigint[] = [1n]
      oddCount = 0
      const hues = ['', '#ffd166', '#ff5fa2', '#7cf3ff', '#9dff8a', '#b77bff', '#ff9f5a', '#5ab0ff']
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (let r = 0; r < N; r++) {
        const y = top + r * cell * 0.866
        const x0 = W / 2 - (r * cell) / 2
        for (let k = 0; k <= r; k++) {
          const v = row[k]
          const x = x0 + k * cell
          if (v !== 0) oddCount++
          ctx.fillStyle = v === 0 ? 'rgba(255,255,255,0.05)' : hues[v]
          const pad = cell > 6 ? cell * 0.06 : 0
          ctx.beginPath()
          ctx.roundRect(x - cell / 2 + pad, y + pad, cell - 2 * pad, cell * 0.866 + 0.5 - 2 * pad, Math.min(6, cell * 0.18))
          ctx.fill()
          if (showNumbers || showMod) {
            const label = showNumbers ? big[k].toString() : String(v)
            const fs = Math.min(cell * 0.42, (cell * 1.5) / Math.max(1, label.length))
            ctx.font = `600 ${fs}px "JetBrains Mono Variable", monospace`
            ctx.fillStyle = v === 0 ? 'rgba(255,255,255,0.45)' : '#0b0d17'
            ctx.fillText(label, x, y + cell * 0.44)
          }
        }
        const next = new Array<number>(r + 2)
        next[0] = 1
        next[r + 1] = 1
        for (let k = 1; k <= r; k++) next[k] = (row[k - 1] + row[k]) % m
        row = next
        if (showNumbers) {
          const nb: bigint[] = [1n]
          for (let k = 1; k <= r; k++) nb.push(big[k - 1] + big[k])
          nb.push(1n)
          big = nb
        }
      }
    }

    function drawNow() {
      if (state.mode === 'subdivide') drawSubdivide()
      else if (state.mode === 'chaos') drawChaos()
      else drawPascal()
      updateStats()
    }

    // ---- Controls ----------------------------------------------------------
    const gm = group(controls, 'Method')
    const panels: Record<Mode, HTMLElement> = {
      subdivide: h('div', { class: 'mode-panel' }),
      chaos: h('div', { class: 'mode-panel' }),
      pascal: h('div', { class: 'mode-panel' }),
    }
    segmented<Mode>(
      gm,
      'How to draw it',
      [
        { value: 'subdivide', label: 'Remove triangles' },
        { value: 'chaos', label: 'Chaos game' },
        { value: 'pascal', label: 'Pascal' },
      ],
      state.mode,
      (m) => setMode(m),
    )
    controls.append(panels.subdivide, panels.chaos, panels.pascal)

    // subdivide
    const gs = group(panels.subdivide, 'Build')
    const fmtDepth = (v: number) => (v >= UNLIMITED ? '∞ (follows zoom)' : String(v))
    const depthS = slider(gs, { label: 'Depth (steps)', min: 0, max: UNLIMITED, step: 1, value: state.depth, format: fmtDepth, hint: 'Slide to the end for unlimited detail, then zoom in as far as you like.' }, (v) => {
      state.depth = v
      requestDraw()
    })
    let buildTimer = 0
    buttons(gs, [
      {
        label: '▶ Build step by step',
        primary: true,
        onClick: () => {
          clearInterval(buildTimer)
          pz.animateTo(homeView(), 500)
          let d = 0
          state.depth = 0
          depthS.set(0)
          requestDraw()
          buildTimer = window.setInterval(() => {
            d++
            state.depth = d
            depthS.set(d)
            requestDraw()
            if (d >= 8) clearInterval(buildTimer)
          }, 750)
        },
      },
    ])
    toggle(gs, 'Outline triangles', true, (v) => {
      state.showOutline = v
      requestDraw()
    })

    // chaos
    const gc = group(panels.chaos, 'Rules of the game')
    const ratioS = slider(gc, { label: 'Jump ratio (fraction of the way to the corner)', min: 0.2, max: 0.8, step: 0.001, value: state.ratio, format: (v) => v.toFixed(3) }, (v) => {
      state.ratio = v
      resetChaos()
      chaosLoop()
    })
    slider(gc, { label: 'Corners', min: 3, max: 8, step: 1, value: state.n }, (v) => {
      state.n = v
      resetChaos()
      chaosLoop()
    })
    toggle(gc, 'Never pick the same corner twice in a row', false, (v) => {
      state.noRepeat = v
      resetChaos()
      chaosLoop()
    })
    buttons(gc, [
      {
        label: 'Best ratio for this shape',
        title: 'The ratio at which the copies just touch',
        onClick: () => {
          let s = 0
          for (let k = 1; k <= Math.floor(state.n / 4); k++) s += Math.cos((2 * Math.PI * k) / state.n)
          state.ratio = 1 - 1 / (2 * (1 + s))
          ratioS.set(state.ratio)
          resetChaos()
          chaosLoop()
        },
      },
    ])
    const gp = group(panels.chaos, 'Play')
    slider(gp, { label: 'Speed (points per frame)', min: 1, max: 3000, step: 1, value: state.speed }, (v) => (state.speed = v))
    const [playBtn] = buttons(gp, [
      {
        label: '❚❚ Pause',
        onClick: () => {
          state.running = !state.running
          playBtn.textContent = state.running ? '❚❚ Pause' : '▶ Play'
          if (state.running) chaosLoop()
          else requestDraw()
        },
      },
      {
        label: 'One step',
        onClick: () => {
          state.running = false
          playBtn.textContent = '▶ Play'
          stopChaos()
          step()
          drawNow()
        },
      },
      {
        label: 'Restart',
        onClick: () => {
          resetChaos()
          chaosLoop()
        },
      },
    ])

    // pascal
    const gpa = group(panels.pascal, "Pascal's triangle")
    const rowOpts = [8, 16, 32, 64, 128, 256, 512]
    slider(gpa, { label: 'Rows', min: 0, max: rowOpts.length - 1, step: 1, value: 1, format: (i) => String(rowOpts[i]) }, (i) => {
      state.rows = rowOpts[i]
      requestDraw()
    })
    slider(gpa, { label: 'Colour numbers that are not divisible by', min: 2, max: 7, step: 1, value: 2 }, (v) => {
      state.mod = v
      requestDraw()
    })

    function setMode(m: Mode, animate = true) {
      state.mode = m
      ;(Object.keys(panels) as Mode[]).forEach((k) => (panels[k].hidden = k !== m))
      stopChaos()
      clearInterval(buildTimer)
      if (animate) pz.animateTo(homeView(), 400)
      stage.classList.toggle('no-interact', m === 'pascal')
      stage.querySelector<HTMLElement>('.hint')?.classList.toggle('gone', m === 'pascal')
      if (m === 'chaos') {
        if (count === 0) resetChaos()
        state.running = true
        playBtn.textContent = '❚❚ Pause'
        chaosLoop()
      }
      requestDraw()
    }
    setMode('subdivide', false)

    // ---- Stats ---------------------------------------------------------------
    const show = readout(stats)
    function updateStats() {
      if (state.mode === 'subdivide') {
        const n = state.depth >= UNLIMITED ? null : state.depth
        show(
          n === null
            ? [
                ['Steps', '∞'],
                ['Triangles on screen', fmtInt(drawnTriangles)],
                ['Area left', '0 %'],
                ['Zoom', `${fmtNum(homeView().scale / pz.view.scale, 3)}×`],
              ]
            : [
                ['Steps', String(n)],
                ['Triangles', `3<sup>${n}</sup> = ${fmtInt(3 ** n)}`],
                ['Side of each', `(½)<sup>${n}</sup> = ${fmtNum(0.5 ** n, 4)}`],
                ['Area left', `(¾)<sup>${n}</sup> = ${fmtNum(100 * 0.75 ** n, 3)} %`],
                ['Total perimeter', `×${fmtNum(1.5 ** n, 3)}`],
              ],
        )
      } else if (state.mode === 'chaos') {
        show([
          ['Points plotted', fmtInt(count)],
          ['Corners', String(state.n)],
          ['Jump ratio', state.ratio.toFixed(3)],
          ['Last corner', lastVertex >= 0 ? `<span style="color:${vColors[lastVertex]}">● ${lastVertex + 1}</span>` : '–'],
        ])
      } else {
        show([
          ['Rows', String(state.rows)],
          ['Entries', fmtInt((state.rows * (state.rows + 1)) / 2)],
          [`Not divisible by ${state.mod}`, fmtInt(oddCount)],
          ...(state.mod === 2 ? ([['Pattern: 2<sup>k</sup> rows → 3<sup>k</sup>', `3<sup>${Math.log2(state.rows)}</sup> = ${fmtInt(3 ** Math.log2(state.rows))}`]] as [string, string][]) : []),
        ])
      }
    }

    setExport(() => canvas)
    setReset(() => pz.animateTo(homeView(), 700))

    return () => {
      cancelAnimationFrame(pending)
      stopChaos()
      clearInterval(buildTimer)
      offResize()
      pz.dispose()
      pts = new Float32Array(0)
      ptsV = new Uint8Array(0)
    }
  },
}

function subdivide(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: number,
  emit: (a: [number, number], b: [number, number], c: [number, number]) => void,
) {
  if (d === 0) return emit(a, b, c)
  const ab: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const bc: [number, number] = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]
  const ca: [number, number] = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2]
  subdivide(a, ab, ca, d - 1, emit)
  subdivide(ab, b, bc, d - 1, emit)
  subdivide(ca, bc, c, d - 1, emit)
}
