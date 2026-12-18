import { autoSize, buttons, fmtInt, fmtNum, group, h, readout, segmented, slider, toggle } from '../ui'
import { PanZoom, type View } from '../panzoom'
import type { Fractal } from './types'

const S3 = Math.sqrt(3)
type Shape = 'snowflake' | 'curve' | 'anti'

/**
 * Koch polyline. Each segment is split in thirds and the middle third is replaced by
 * a "tent" whose base angle is `angle`. `t` scales the height of the newest tents (for morphing).
 */
export function kochPoints(shape: Shape, depth: number, angle: number, t = 1): Float64Array {
  let pts: number[]
  if (shape === 'curve') pts = [-1.2, -0.25, 1.2, -0.25]
  else pts = [-1, -S3 / 3, 0, (2 * S3) / 3, 1, -S3 / 3, -1, -S3 / 3] // clockwise: tents point outwards
  const sign = shape === 'anti' ? -1 : 1
  const k = Math.tan(angle) / 6
  for (let d = 0; d < depth; d++) {
    const last = d === depth - 1
    const hk = k * (last ? t : 1)
    const out: number[] = [pts[0], pts[1]]
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3]
      const dx = bx - ax, dy = by - ay
      // left normal for a clockwise polygon points outwards
      const nx = -dy * sign, ny = dx * sign
      const px = ax + dx / 2 + nx * hk
      const py = ay + dy / 2 + ny * hk
      out.push(ax + dx / 3, ay + dy / 3, px, py, ax + (2 * dx) / 3, ay + (2 * dy) / 3, bx, by)
    }
    pts = out
  }
  return new Float64Array(pts)
}

/** Similarity dimension of the generalised Koch curve with tent base angle θ. */
function dimension(angle: number): number {
  const r1 = 1 / 3
  const r2 = 1 / 6 / Math.cos(angle)
  // solve 2·r1^D + 2·r2^D = 1 by bisection
  let lo = 0.5, hi = 2
  for (let i = 0; i < 60; i++) {
    const D = (lo + hi) / 2
    if (2 * r1 ** D + 2 * r2 ** D > 1) lo = D
    else hi = D
  }
  return (lo + hi) / 2
}

export const koch: Fractal = {
  id: 'koch',
  name: 'Koch snowflake',
  tagline: 'An infinitely long coastline wrapped around a finite area.',
  year: '1904',
  discoverer: 'Helge von Koch',
  dimension: '≈ 1.262',
  accent: '#8ad8ff',
  hint: 'Drag to pan · scroll or pinch to zoom into the coastline',
  learn: `
<h2>The recipe</h2>
<ol>
  <li>Start with an equilateral triangle.</li>
  <li>Split every side into three equal parts.</li>
  <li>On the middle part, build a smaller equilateral triangle pointing outwards, and remove its base.</li>
  <li>Repeat on every new side, forever.</li>
</ol>
<p>Turn on <em>Show previous step</em> to see exactly where each new spike is added.</p>

<h2>Infinite length, finite area</h2>
<p>Each step replaces every segment with <strong>4</strong> segments that are each <strong>⅓</strong> as long. So the perimeter is multiplied by $\\tfrac43$ every time:</p>
$$P_n = 3 \\cdot \\left(\\tfrac43\\right)^n \\longrightarrow \\infty$$
<p>But the area grows by smaller and smaller amounts. Step $n$ adds $3\\cdot 4^{n-1}$ triangles, each $\\left(\\tfrac19\\right)^n$ the size of the original. Adding these up gives a geometric series that converges:</p>
$$A_\\infty = \\tfrac{8}{5} A_0$$
<p>So the snowflake fits inside a circle, has an area just 60% bigger than the starting triangle, and yet its border is <strong>infinitely long</strong>. You could paint it but never fence it in. Watch both numbers in the table on the right.</p>

<h2>The coastline paradox</h2>
<p>How long is the coast of Britain? The answer depends on your ruler: a shorter ruler follows more nooks and crannies and gives a longer coast. Lewis Fry Richardson noticed this in the 1950s, and Benoit Mandelbrot used the Koch curve to explain it in his 1967 paper <em>How Long Is the Coast of Britain?</em></p>

<h2>Fractal dimension</h2>
<p>The curve is made of 4 copies of itself, each scaled by $\\tfrac13$. So $3^D = 4$:</p>
$$D = \\frac{\\log 4}{\\log 3} \\approx 1.2619$$
<p>That is a little more than a line. Try changing the <em>spike angle</em>: steeper spikes make a more crumpled curve with a higher dimension, and the readout recalculates it for you.</p>

<h2>A curve with no tangents</h2>
<p>Helge von Koch, a Swedish mathematician, introduced it in 1904. He was not after pretty pictures: he wanted a simple example of a curve that is continuous everywhere but has no well-defined direction (tangent) at <em>any</em> point. Zoom in anywhere and it never straightens out.</p>
`,

  thumbnail(canvas) {
    const ctx = canvas.getContext('2d')!
    const W = canvas.width
    const H = canvas.height
    ctx.fillStyle = '#0b0d17'
    ctx.fillRect(0, 0, W, H)
    const p = kochPoints('snowflake', 4, Math.PI / 3)
    const s = Math.min(W, H) / 2.5
    ctx.beginPath()
    for (let i = 0; i < p.length; i += 2) ctx.lineTo(W / 2 + p[i] * s, H / 2 - p[i + 1] * s)
    ctx.closePath()
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#8ad8ff')
    g.addColorStop(1, '#b77bff')
    ctx.fillStyle = 'rgba(138,216,255,0.12)'
    ctx.fill()
    ctx.strokeStyle = g
    ctx.lineWidth = 1.5
    ctx.stroke()
  },

  mount({ stage, controls, stats, setExport, setReset }) {
    const canvas = h('canvas', { class: 'main' })
    stage.append(canvas)
    const ctx = canvas.getContext('2d')!
    let W = 1
    let H = 1
    let dpr = 1

    const state = { shape: 'snowflake' as Shape, depth: 3, angle: 60, ghost: false, fill: true, t: 1 }
    const homeView = (): View => ({ cx: 0, cy: state.shape === 'curve' ? 0.05 : 0.0, scale: Math.max(2.9 / W, 2.75 / H) })

    const pz = new PanZoom(stage, { view: { cx: 0, cy: 0, scale: 0.01 }, minScale: 1e-7, maxScale: 0.05, onChange: () => requestDraw() })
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
      pending = requestAnimationFrame(draw)
    }

    const path = (p: Float64Array, close: boolean) => {
      const { cx, cy, scale } = pz.view
      ctx.beginPath()
      ctx.moveTo((p[0] - cx) / scale + W / 2, -(p[1] - cy) / scale + H / 2)
      for (let i = 2; i < p.length; i += 2) ctx.lineTo((p[i] - cx) / scale + W / 2, -(p[i + 1] - cy) / scale + H / 2)
      if (close) ctx.closePath()
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = '#0b0d17'
      ctx.fillRect(0, 0, W, H)
      const angle = (state.angle * Math.PI) / 180
      const closed = state.shape !== 'curve'

      if (state.ghost && state.depth > 0) {
        path(kochPoints(state.shape, state.depth - 1, angle), closed)
        ctx.strokeStyle = 'rgba(255,209,102,0.55)'
        ctx.setLineDash([4, 4])
        ctx.lineWidth = 1.25
        ctx.stroke()
        ctx.setLineDash([])
      }

      const p = kochPoints(state.shape, state.depth, angle, state.t)
      path(p, closed)
      const g = ctx.createLinearGradient(0, 0, W, H)
      g.addColorStop(0, '#8ad8ff')
      g.addColorStop(0.5, '#a9a6ff')
      g.addColorStop(1, '#ff8fd0')
      if (state.fill && closed) {
        ctx.fillStyle = 'rgba(138,216,255,0.10)'
        ctx.fill('evenodd')
      }
      ctx.strokeStyle = g
      ctx.lineWidth = state.depth > 6 ? 1 : 1.6
      ctx.lineJoin = 'round'
      ctx.stroke()
      updateStats()
    }

    // ---- controls ----
    const gs = group(controls, 'Shape')
    segmented<Shape>(
      gs,
      'Start from',
      [
        { value: 'snowflake', label: 'Snowflake' },
        { value: 'curve', label: 'Single curve' },
        { value: 'anti', label: 'Anti-snowflake' },
      ],
      state.shape,
      (v) => {
        state.shape = v
        pz.animateTo(homeView(), 400)
        requestDraw()
      },
    )
    const gb = group(controls, 'Build')
    let morph = 0
    const animateTo = (d: number) => {
      cancelAnimationFrame(morph)
      const grow = d > state.depth
      state.depth = d
      if (!grow) {
        state.t = 1
        requestDraw()
        return
      }
      const t0 = performance.now()
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / 550)
        state.t = 1 - Math.pow(1 - k, 3)
        draw()
        if (k < 1) morph = requestAnimationFrame(tick)
      }
      morph = requestAnimationFrame(tick)
    }
    const depthS = slider(gb, { label: 'Depth (steps)', min: 0, max: 8, step: 1, value: state.depth }, (v) => animateTo(v))
    let buildTimer = 0
    buttons(gb, [
      {
        label: '▶ Grow step by step',
        primary: true,
        onClick: () => {
          clearInterval(buildTimer)
          pz.animateTo(homeView(), 400)
          state.depth = 0
          depthS.set(0)
          requestDraw()
          let d = 0
          buildTimer = window.setInterval(() => {
            d++
            depthS.set(d)
            animateTo(d)
            if (d >= 6) clearInterval(buildTimer)
          }, 900)
        },
      },
    ])
    toggle(gb, 'Show previous step', false, (v) => {
      state.ghost = v
      requestDraw()
    })
    toggle(gb, 'Fill inside', true, (v) => {
      state.fill = v
      requestDraw()
    })
    const ge = group(controls, 'Experiment')
    slider(ge, { label: 'Spike angle', min: 0, max: 84, step: 1, value: 60, format: (v) => `${v}°`, hint: 'The classic snowflake uses 60°, giving equilateral spikes.' }, (v) => {
      state.angle = v
      state.t = 1
      requestDraw()
    })

    // ---- stats ----
    const show = readout(stats)
    const table = h('table', { class: 'levels' })
    stats.append(table)
    function updateStats() {
      const n = state.depth
      const curve = state.shape === 'curve'
      const classic = state.angle === 60
      const D = dimension((state.angle * Math.PI) / 180)
      const rows: [string, string][] = [
        ['Steps', String(n)],
        ['Segments', `${curve ? '' : '3 · '}4<sup>${n}</sup> = ${fmtInt((curve ? 1 : 3) * 4 ** n)}`],
        ['Dimension', `${D.toFixed(4)}${classic ? ' = log 4 / log 3' : ''}`],
      ]
      show(rows)
      if (!classic) {
        table.innerHTML = `<caption>Perimeter and area tables are for the classic 60° spike.</caption>`
        return
      }
      const lines = Array.from({ length: n + 1 }, (_, i) => {
        const perim = (curve ? 1 : 3) * (4 / 3) ** i
        const area = state.shape === 'anti' ? 2 / 5 + (3 / 5) * (4 / 9) ** i : 8 / 5 - (3 / 5) * (4 / 9) ** i
        return `<tr${i === n ? ' class="current"' : ''}><td>${i}</td><td>${fmtNum(perim, 3)}</td>${curve ? '' : `<td>${fmtNum(area, 4)}</td>`}</tr>`
      }).join('')
      table.innerHTML = `<thead><tr><th>Step</th><th>Length</th>${curve ? '' : '<th>Area</th>'}</tr></thead><tbody>${lines}</tbody>
        <tfoot><tr><td>∞</td><td>∞</td>${curve ? '' : `<td>${state.shape === 'anti' ? '0.4' : '1.6'}</td>`}</tr></tfoot>
        <caption>Length relative to the starting ${curve ? 'segment' : 'side'}; area relative to the starting triangle.</caption>`
    }

    setExport(() => canvas)
    setReset(() => pz.animateTo(homeView(), 600))

    return () => {
      cancelAnimationFrame(pending)
      cancelAnimationFrame(morph)
      clearInterval(buildTimer)
      offResize()
      pz.dispose()
    }
  },
}
