import { buttons, fmtNum, group, h, readout, slider, toast, toggle } from '../ui'
import { PanZoom, type View } from '../panzoom'
import { PALETTES, autoIterations, createEscapeRenderer, escapeControls, iterate } from './escape'
import { escapeThumb } from './mandelbrot'
import type { Fractal } from './types'

const fitHome = (el: HTMLElement): View => ({ cx: 0, cy: 0, scale: Math.max(3.4 / (el.clientWidth || 800), 2.4 / (el.clientHeight || 600)) })

const PRESETS: { name: string; c: [number, number] }[] = [
  { name: 'Douady rabbit', c: [-0.123, 0.745] },
  { name: 'Dragon', c: [-0.8, 0.156] },
  { name: 'Siegel disk', c: [-0.390541, -0.586788] },
  { name: 'Dendrite', c: [0, 1] },
  { name: 'San Marco', c: [-0.75, 0] },
  { name: 'Galaxy', c: [-0.7269, 0.1889] },
  { name: 'Lightning', c: [-0.162, 1.04] },
  { name: 'Dust (outside M)', c: [0.285, 0.52] },
]

const INSET = { cx: -0.6, cy: 0, w: 3.2 }

export const julia: Fractal = {
  id: 'julia',
  name: 'Julia sets',
  tagline: 'The same formula, but now $c$ is fixed and the starting point moves. One set for every $c$.',
  year: '1918',
  discoverer: 'Gaston Julia & Pierre Fatou',
  dimension: '1 to 2',
  dimensionLabel: 'Dimension, depending on c',
  field: '#0E7A64',
  onField: '#F5F4EF',
  accent: '#0B6654',
  hint: 'Drag to pan · scroll or pinch to zoom · pick c in the mini-map (bottom right)',
  learn: `
<h2>A whole family of fractals</h2>
<p>Julia sets use the same rule as the Mandelbrot set, $z_{n+1} = z_n^2 + c$, with one twist. Now $c$ is a <strong>fixed</strong> number you choose, and each pixel is a different <strong>starting point</strong> $z_0$.</p>
<p>The dark region is the <em>filled Julia set</em>: all starting points whose orbit stays bounded. Its edge is the <strong>Julia set</strong> itself. Every value of $c$ gives a different shape, so there are infinitely many Julia sets.</p>

<div class="callout"><strong>Try it:</strong> drag the yellow marker around the mini-map of the Mandelbrot set in the corner. Watch how the Julia set changes as $c$ moves. Move it slowly across the edge of the Mandelbrot set and watch the shape break apart.</div>

<h2>The big connection</h2>
<p>The Mandelbrot set is a map of all Julia sets:</p>
<ul>
  <li>If $c$ is <strong>inside</strong> the Mandelbrot set, the Julia set is one connected piece.</li>
  <li>If $c$ is <strong>outside</strong>, the Julia set falls apart into infinitely many disconnected points, called <em>Fatou dust</em> or a Cantor set.</li>
</ul>
<p>That is in fact how the Mandelbrot set is defined by mathematicians: it is the set of $c$ whose Julia set is connected. Checking whether $0$ escapes (the Mandelbrot test) turns out to be the same thing.</p>

<h2>Shapes you can find</h2>
<ul>
  <li><strong>Douady's rabbit</strong> ($c \\approx -0.123 + 0.745i$): in the period-3 bulb. Every "ear" has three lobes meeting at a point.</li>
  <li><strong>San Marco</strong> ($c = -0.75$): looks like the basilica in Venice and its reflection in a flooded square.</li>
  <li><strong>Dendrite</strong> ($c = i$): a tree with no inside at all, just branches.</li>
  <li><strong>Siegel disk</strong>: points inside rotate around a centre forever, like a planet in orbit, never settling down.</li>
</ul>

<h2>Self-similarity</h2>
<p>Zoom into the edge of a Julia set and you see the same shapes again and again. That is because the rule $z \\mapsto z^2 + c$ maps the Julia set onto itself: every little piece is a distorted copy of the whole.</p>

<h2>A bit of history</h2>
<p>French mathematicians Gaston Julia and Pierre Fatou studied these sets around 1917 to 1918, decades before computers could draw them. Julia did much of this work while recovering from a severe wound received in the First World War. The sets were almost forgotten until computer graphics revealed their beauty in the 1980s.</p>
`,

  thumbnail(canvas) {
    escapeThumb(canvas, (x, y) => [x, y, -0.8, 0.156], { cx: 0, cy: 0, w: 3.1 }, PALETTES[1])
  },

  mount({ stage, controls, stats, params, setExport, setReset }) {
    const canvas = h('canvas', { class: 'main' })
    stage.append(canvas)
    const r = createEscapeRenderer(canvas)
    if (!r.ok) {
      stage.append(h('div', { class: 'error' }, 'This explorer needs WebGL, which your browser has turned off.'))
      return () => {}
    }

    // Mini-map of the Mandelbrot set for choosing c.
    const insetCanvas = h('canvas', {})
    const insetMarks = h('canvas', {})
    const inset = h('div', { class: 'inset no-pan', title: 'Click or drag to choose c' }, insetCanvas, insetMarks, h('span', {}, 'Choose c'))
    stage.append(inset)
    const ir = createEscapeRenderer(insetCanvas)

    const state = { c: [-0.8, 0.156] as [number, number], animate: false }
    const qc = params.get('c')?.split(',').map(Number)
    if (qc && qc.length === 2 && qc.every(isFinite)) state.c = [qc[0], qc[1]]

    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let interacting = false
    let pending = 0
    const draw = () => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(() => {
        const ep = esc.params()
        if (esc.autoIter()) {
          ep.maxIter = autoIterations(pz.view.scale, 150)
          esc.iter.set(ep.maxIter)
        }
        r.render({ ...ep, cx: pz.view.cx, cy: pz.view.cy, scale: pz.view.scale, mode: 1, c: state.c }, interacting ? dpr * 0.5 : dpr)
        drawInsetMarker()
        updateStats(ep.maxIter)
      })
    }

    const pz = new PanZoom(stage, {
      view: fitHome(stage),
      minScale: 2.5e-8,
      maxScale: 0.05,
      onChange: (_v, i) => {
        interacting = i
        draw()
      },
      onMinScale: () => toast(stage, 'You have reached the precision limit of your graphics card.'),
    })

    const ro = new ResizeObserver(() => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      drawInset()
      draw()
    })
    ro.observe(stage)

    // ---- inset interaction ----
    const insetToC = (e: PointerEvent): [number, number] => {
      const b = insetCanvas.getBoundingClientRect()
      const s = INSET.w / b.width
      return [INSET.cx + (e.clientX - b.left - b.width / 2) * s, INSET.cy - (e.clientY - b.top - b.height / 2) * s]
    }
    let dragging = false
    inset.addEventListener('pointerdown', (e) => {
      dragging = true
      inset.setPointerCapture(e.pointerId)
      setC(insetToC(e))
    })
    inset.addEventListener('pointermove', (e) => dragging && setC(insetToC(e)))
    inset.addEventListener('pointerup', () => (dragging = false))
    inset.addEventListener('pointercancel', () => (dragging = false))

    function drawInset() {
      const b = insetCanvas.getBoundingClientRect()
      if (!b.width) return
      ir.render(
        { cx: INSET.cx, cy: INSET.cy, scale: INSET.w / b.width, maxIter: 120, mode: 0, c: [0, 0], bands: false, density: 0.12, offset: 0, palette: PALETTES[6] },
        dpr,
      )
    }
    function drawInsetMarker() {
      const b = insetCanvas.getBoundingClientRect()
      insetMarks.width = Math.round(b.width * dpr)
      insetMarks.height = Math.round(b.height * dpr)
      const ctx = insetMarks.getContext('2d')!
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const s = INSET.w / b.width
      const x = (state.c[0] - INSET.cx) / s + b.width / 2
      const y = -(state.c[1] - INSET.cy) / s + b.height / 2
      ctx.strokeStyle = 'rgba(22,22,26,0.45)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, b.height)
      ctx.moveTo(0, y)
      ctx.lineTo(b.width, y)
      ctx.stroke()
      ctx.fillStyle = '#E4472B'
      ctx.strokeStyle = '#F5F4EF'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }

    function setC(c: [number, number], fromSlider = false) {
      state.c = c
      if (!fromSlider) {
        reS.set(c[0])
        imS.set(c[1])
      }
      draw()
    }

    // ---- controls ----
    const g = group(controls, 'Choose c')
    const reS = slider(g, { label: 'Real part of c', min: -2, max: 1, step: 0.0005, value: state.c[0], format: (v) => v.toFixed(4) }, (v) => setC([v, state.c[1]], true))
    const imS = slider(g, { label: 'Imaginary part of c', min: -1.5, max: 1.5, step: 0.0005, value: state.c[1], format: (v) => v.toFixed(4) }, (v) => setC([state.c[0], v], true))
    const chips = h('div', { class: 'chips' })
    for (const p of PRESETS) {
      const b = h('button', { type: 'button', class: 'chip' }, p.name)
      b.addEventListener('click', () => {
        animT.set(false, false)
        setC([...p.c])
        pz.animateTo(fitHome(stage), 600)
      })
      chips.append(b)
    }
    g.append(chips)

    let raf = 0
    let angle = Math.atan2(state.c[1], state.c[0])
    const radius = 0.7885
    const tick = () => {
      angle += 0.004
      setC([radius * Math.cos(angle), radius * Math.sin(angle)])
      raf = requestAnimationFrame(tick)
    }
    const animT = toggle(g, 'Animate: move c around a circle', false, (v) => {
      cancelAnimationFrame(raf)
      if (v) raf = requestAnimationFrame(tick)
    })
    buttons(g, [
      {
        label: '← See c in the Mandelbrot set',
        onClick: () => {
          location.hash = `#/mandelbrot?at=${state.c[0].toFixed(6)},${state.c[1].toFixed(6)},0.00035`
        },
      },
    ])

    const esc = escapeControls(controls, draw, { iter: 250, palette: 'viridian' })

    const show = readout(stats)
    function updateStats(maxIter: number) {
      const n = iterate(0, 0, state.c[0], state.c[1], 1000)
      show([
        ['c', `${fmtNum(state.c[0], 4)} ${state.c[1] < 0 ? '−' : '+'} ${fmtNum(Math.abs(state.c[1]), 4)}i`],
        ['c in Mandelbrot set?', n < 0 ? '<span class="good">Yes</span>' : `<span class="bad">No (escapes in ${n} steps)</span>`],
        ['So the Julia set is…', n < 0 ? 'one connected piece' : 'disconnected dust'],
        ['Zoom', `${fmtNum(fitHome(stage).scale / pz.view.scale, 3)}×`],
        ['Iterations', String(maxIter)],
      ])
    }

    setExport(() => canvas)
    setReset(() => pz.animateTo(fitHome(stage), 900))

    return () => {
      cancelAnimationFrame(pending)
      cancelAnimationFrame(raf)
      ro.disconnect()
      pz.dispose()
      esc.dispose()
      r.dispose()
      ir.dispose()
    }
  },
}
