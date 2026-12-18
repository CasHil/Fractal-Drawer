import { autoSize, buttons, fmtNum, group, h, readout, toast, toggle } from '../ui'
import { PanZoom, type View } from '../panzoom'
import { PALETTES, autoIterations, createEscapeRenderer, escapeControls, fieldMix, hexRgb, iterate, paletteColor } from './escape'
import type { Fractal } from './types'

const fitHome = (el: HTMLElement): View => ({ cx: -0.6, cy: 0, scale: Math.max(3.4 / (el.clientWidth || 800), 2.5 / (el.clientHeight || 600)) })

const PRESETS: { name: string; cx: number; cy: number; width: number }[] = [
  { name: 'Whole set', cx: -0.6, cy: 0, width: 3.6 },
  { name: 'Seahorse Valley', cx: -0.7453, cy: 0.1127, width: 0.012 },
  { name: 'Elephant Valley', cx: 0.2822, cy: 0.0105, width: 0.03 },
  { name: 'Double spiral', cx: -0.761574, cy: -0.0847596, width: 0.0012 },
  { name: 'Baby Mandelbrot', cx: -1.7549, cy: 0, width: 0.045 },
  { name: 'Lightning', cx: -0.170337, cy: -1.06506, width: 0.006 },
]

export const mandelbrot: Fractal = {
  id: 'mandelbrot',
  name: 'Mandelbrot set',
  tagline: 'One tiny formula, $z \\mapsto z^2 + c$, and a coastline of infinite detail.',
  year: '1980',
  discoverer: 'Benoit Mandelbrot',
  dimension: '2',
  dimensionLabel: 'Dimension of its edge',
  field: '#1D3FBB',
  onField: '#F5F4EF',
  accent: '#1D3FBB',
  hint: 'Drag to pan · scroll or pinch to zoom · double-click to dive · click a point to see its orbit',
  learn: `
<h2>What am I looking at?</h2>
<p>Every pixel is a complex number $c = x + iy$. Starting from $z_0 = 0$ we apply one rule over and over:</p>
$$z_{n+1} = z_n^2 + c$$
<p>For some values of $c$ the numbers $z_n$ stay small forever. For others they shoot off to infinity. The <strong>Mandelbrot set</strong> is the set of all $c$ that stay bounded. Those points are drawn dark. Everything else is coloured by <em>how quickly</em> it escaped, which is what creates the glowing bands.</p>

<div class="callout"><strong>Try it:</strong> turn on <em>Show orbit</em> and move your mouse. The line traces $z_0, z_1, z_2, \\dots$ for the point under your cursor. Inside the set the path spirals or settles into a loop. Outside it, the path flies off the screen.</div>

<h2>Why does "escape" mean $|z| > 2$?</h2>
<p>Once $|z_n| > 2$ (and $|z_n| \\ge |c|$), each step makes $|z|$ bigger than before, and the growth speeds up, so the orbit can never come back. That gives a simple stopping test. If $|z_n|$ has not passed 2 after the maximum number of iterations, we assume the point is in the set. That is why deep zooms need more iterations: points near the edge take longer to make up their minds.</p>

<h2>Landmarks</h2>
<ul>
  <li><strong>The main cardioid</strong>: the big heart shape. For these $c$ the orbit settles on a single fixed point.</li>
  <li><strong>The period-2 bulb</strong>: the disc to its left, centred on $-1$ with radius $\\tfrac14$. Orbits there bounce between two values.</li>
  <li><strong>Bulbs everywhere</strong>: each bulb touching the cardioid has its own period. Count the spokes of the antenna sticking out of a bulb and you get its period.</li>
  <li><strong>Baby Mandelbrots</strong>: zoom anywhere along the filaments and you will find small copies of the whole set. Try the <em>Baby Mandelbrot</em> preset.</li>
</ul>

<h2>Surprising facts</h2>
<ul>
  <li>The set is <strong>connected</strong>: all those islands are joined by impossibly thin filaments (proved by Adrien Douady and John Hubbard, 1982).</li>
  <li>Its boundary is so wrinkly that its fractal dimension is <strong>2</strong>, the same as a filled square (Mitsuhiro Shishikura, 1998).</li>
  <li>Its area is about $1.5066$, yet nobody knows the exact value.</li>
  <li>The set is a map of all <a href="#/julia">Julia sets</a>: if $c$ is inside, the Julia set for $c$ is one connected piece; if $c$ is outside, it shatters into dust. Click a point, then press <em>Open its Julia set</em>.</li>
</ul>

<h2>A bit of history</h2>
<p>Robert Brooks and Peter Matelski drew a crude picture of the set in 1978. Benoit Mandelbrot, working at IBM, made the first detailed computer images in 1980 and brought it to fame. He also coined the word <em>fractal</em>, from Latin <em>fractus</em>, "broken".</p>

<h2>Limits of this explorer</h2>
<p>Your graphics card computes with 32-bit numbers, so after about 100,000× zoom the image turns blocky. Professional deep-zoom software uses much higher precision to zoom past $10^{1000}\\times$.</p>
`,

  thumbnail(canvas) {
    escapeThumb(canvas, (x, y) => [0, 0, x, y], { cx: -0.65, cy: 0, w: 3.0 }, PALETTES[0])
  },

  mount({ stage, controls, stats, params, setExport, setReset }) {
    const canvas = h('canvas', { class: 'main' })
    const overlay = h('canvas', { class: 'overlay' })
    stage.append(canvas, overlay)
    const r = createEscapeRenderer(canvas)
    if (!r.ok) {
      stage.append(h('div', { class: 'error' }, 'This explorer needs WebGL, which your browser has turned off.'))
      return () => {}
    }
    let dpr = 1
    let interacting = false
    let pending = 0
    const draw = () => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(() => {
        const ep = esc.params()
        if (esc.autoIter()) {
          ep.maxIter = autoIterations(pz.view.scale, 120)
          esc.iter.set(ep.maxIter)
        }
        r.render({ ...ep, cx: pz.view.cx, cy: pz.view.cy, scale: pz.view.scale, mode: 0, c: [0, 0] }, interacting ? dpr * 0.5 : dpr)
        drawOrbit()
        updateStats(ep.maxIter)
      })
    }

    const initial = fitHome(stage)
    const q = params.get('at')?.split(',').map(Number)
    if (q && q.length === 3 && q.every(isFinite)) Object.assign(initial, { cx: q[0], cy: q[1], scale: q[2] })

    const pz = new PanZoom(stage, {
      view: initial,
      minScale: 2.5e-8,
      maxScale: 0.05,
      onChange: (_v, i) => {
        interacting = i
        draw()
      },
      onHover: (x, y, inside) => {
        hover = inside ? pz.toWorld(x, y) : null
        if (!pinned) drawOrbit()
        updateStats(esc.params().maxIter)
      },
      onTap: (x, y) => {
        pinned = pz.toWorld(x, y)
        drawOrbit()
        updateStats(esc.params().maxIter)
      },
      onMinScale: () => toast(stage, 'You have reached the precision limit of your graphics card.'),
    })

    const offResize = autoSize(overlay, stage, (_w, _h, d) => {
      dpr = d
      draw()
    })

    // ---- Controls -------------------------------------------------------
    const gp = group(controls, 'Explore')
    const presetRow = h('div', { class: 'chips' })
    for (const p of PRESETS) {
      const b = h('button', { type: 'button', class: 'chip' }, p.name)
      b.addEventListener('click', () => {
        const w = stage.clientWidth || 800
        pz.animateTo({ cx: p.cx, cy: p.cy, scale: p.width / w }, 1400)
      })
      presetRow.append(b)
    }
    gp.append(presetRow)

    let showOrbit = true
    let hover: { x: number; y: number } | null = null
    let pinned: { x: number; y: number } | null = null
    toggle(gp, 'Show orbit of the point under the cursor', true, (v) => {
      showOrbit = v
      drawOrbit()
    })
    const [juliaBtn] = buttons(gp, [
      {
        label: 'Open its Julia set →',
        primary: true,
        onClick: () => {
          const p = pinned ?? hover ?? { x: -0.8, y: 0.156 }
          location.hash = `#/julia?c=${p.x.toFixed(6)},${p.y.toFixed(6)}`
        },
      },
    ])
    juliaBtn.title = 'Click a point on the set first'

    const esc = escapeControls(controls, draw, { iter: 200, palette: 'cobalt' })

    // ---- Stats ----------------------------------------------------------
    const show = readout(stats)
    function updateStats(maxIter: number) {
      const p = pinned ?? hover
      const zoom = fitHome(stage).scale / pz.view.scale
      const rows: [string, string][] = [
        ['Centre', `${fmtNum(pz.view.cx, 7)} ${pz.view.cy < 0 ? '−' : '+'} ${fmtNum(Math.abs(pz.view.cy), 7)}i`],
        ['Zoom', `${fmtNum(zoom, 3)}×`],
        ['Iterations', String(maxIter)],
      ]
      if (p) {
        const n = iterate(0, 0, p.x, p.y, maxIter)
        rows.push([pinned ? 'Selected c' : 'c under cursor', `${fmtNum(p.x, 5)} ${p.y < 0 ? '−' : '+'} ${fmtNum(Math.abs(p.y), 5)}i`])
        rows.push(['Verdict', n < 0 ? '<span class="good">Stays bounded: in the set</span>' : `<span class="bad">Escapes after ${n} steps</span>`])
      } else {
        rows.push(['Tip', 'Hover or click the image'])
      }
      show(rows)
    }

    // ---- Orbit overlay ---------------------------------------------------
    const octx = overlay.getContext('2d')!
    function drawOrbit() {
      octx.setTransform(1, 0, 0, 1, 0, 0)
      octx.clearRect(0, 0, overlay.width, overlay.height)
      const p = pinned ?? hover
      if (!showOrbit || !p) return
      const pts: number[] = [0, 0]
      iterate(0, 0, p.x, p.y, 400, pts)
      const W = overlay.width / dpr
      const H = overlay.height / dpr
      octx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const sx = (x: number) => (x - pz.view.cx) / pz.view.scale + W / 2
      const sy = (y: number) => -(y - pz.view.cy) / pz.view.scale + H / 2
      octx.lineWidth = 1.5
      octx.lineJoin = 'round'
      const n = pts.length / 2
      for (let i = 1; i < n; i++) {
        const a = 1 - (i / n) * 0.75
        octx.strokeStyle = `rgba(255,255,255,${(a * 0.85).toFixed(3)})`
        octx.beginPath()
        octx.moveTo(sx(pts[2 * i - 2]), sy(pts[2 * i - 1]))
        octx.lineTo(sx(pts[2 * i]), sy(pts[2 * i + 1]))
        octx.stroke()
      }
      for (let i = 0; i < Math.min(n, 60); i++) {
        octx.fillStyle = i === 0 ? '#F2B705' : 'rgba(255,255,255,0.9)'
        octx.beginPath()
        octx.arc(sx(pts[2 * i]), sy(pts[2 * i + 1]), i === 0 ? 4 : 2.2, 0, Math.PI * 2)
        octx.fill()
      }
      // the point c itself
      octx.strokeStyle = '#F2B705'
      octx.lineWidth = 2
      octx.beginPath()
      octx.arc(sx(p.x), sy(p.y), 7, 0, Math.PI * 2)
      octx.stroke()
    }

    setExport(() => canvas)
    setReset(() => pz.animateTo(fitHome(stage), 1000))

    return () => {
      cancelAnimationFrame(pending)
      offResize()
      pz.dispose()
      esc.dispose()
      r.dispose()
    }
  },
}

/** Low-res CPU render used for home-page thumbnails. */
export function escapeThumb(
  canvas: HTMLCanvasElement,
  setup: (x: number, y: number) => [number, number, number, number],
  view: { cx: number; cy: number; w: number },
  pal: (typeof PALETTES)[number],
) {
  const W = canvas.width
  const H = canvas.height
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(W, H)
  const s = view.w / Math.min(W, H * 1.6)
  const field = hexRgb(pal.field)
  const interior = hexRgb(pal.interior)
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = view.cx + (i - W / 2) * s
      const y = view.cy - (j - H / 2) * s
      const [zx, zy, cx, cy] = setup(x, y)
      let a = zx
      let b = zy
      let n = 0
      let r2 = 0
      const max = 160
      for (; n < max; n++) {
        const t = a * a - b * b + cx
        b = 2 * a * b + cy
        a = t
        r2 = a * a + b * b
        if (r2 > 256) break
      }
      let col = interior
      if (n < max) {
        const sn = n - Math.log2(Math.log2(r2)) + 4
        const c = paletteColor(pal, Math.sqrt(Math.max(sn, 0)) * 0.12)
        const k = fieldMix(sn)
        col = [field[0] + (c[0] - field[0]) * k, field[1] + (c[1] - field[1]) * k, field[2] + (c[2] - field[2]) * k]
      }
      const o = (j * W + i) * 4
      img.data[o] = col[0] * 255
      img.data[o + 1] = col[1] * 255
      img.data[o + 2] = col[2] * 255
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
}
