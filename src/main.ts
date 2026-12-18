import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/source-serif-4'
import '@fontsource-variable/jetbrains-mono'
import 'katex/dist/katex.min.css'
import './style.css'
import { FRACTALS } from './fractals'
import type { Fractal } from './fractals/types'
import { renderHome } from './home'
import { downloadCanvas, h, mathHtml } from './ui'

const view = document.getElementById('view')!
const nav = document.getElementById('nav')!

for (const f of FRACTALS) {
  nav.append(h('a', { href: `#/${f.id}`, 'data-id': f.id, style: `--field:${f.field}` }, h('i', { 'aria-hidden': 'true' }), f.name))
}

let cleanup: (() => void) | null = null

function route() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?')
  const fractal = FRACTALS.find((f) => f.id === path)
  cleanup?.()
  cleanup = null
  view.replaceChildren()
  window.scrollTo({ top: 0 })
  nav.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.dataset.id === fractal?.id))
  document.body.dataset.page = fractal ? 'fractal' : 'home'
  if (fractal) {
    document.title = `${fractal.name} · Fractal Drawer`
    cleanup = renderFractal(fractal, new URLSearchParams(query))
    nav.querySelector('a.active')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  } else {
    document.title = 'Fractal Drawer · Explore infinite patterns'
    cleanup = renderHome(view)
  }
}

function renderFractal(f: Fractal, params: URLSearchParams): () => void {
  const stage = h('div', { class: 'stage' })
  const controls = h('div', { class: 'controls' })
  const stats = h('div', { class: 'stats' })
  let exportFn: (() => HTMLCanvasElement) | null = null
  let resetFn: (() => void) | null = null

  const hud = h(
    'div',
    { class: 'hud no-pan' },
    h('h1', {}, f.name),
    h('p', { class: 'hud-dim' }, h('span', {}, f.dimensionLabel ?? 'Fractal dimension'), h('strong', {}, f.dimension)),
  )
  const tools = h('div', { class: 'hud-tools no-pan' })
  const resetBtn = h('button', { type: 'button', class: 'icon-btn', title: 'Reset view', 'aria-label': 'Reset view', html: ICONS.reset })
  const saveBtn = h('button', { type: 'button', class: 'icon-btn', title: 'Save as PNG', 'aria-label': 'Save as PNG', html: ICONS.download })
  const fullBtn = h('button', { type: 'button', class: 'icon-btn', title: 'Full screen', 'aria-label': 'Full screen', html: ICONS.expand })
  resetBtn.addEventListener('click', () => resetFn?.())
  saveBtn.addEventListener('click', () => exportFn && downloadCanvas(exportFn(), f.id))
  fullBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else stage.requestFullscreen?.()
  })
  tools.append(resetBtn, saveBtn, fullBtn)
  const hint = h('div', { class: 'hint' }, f.hint)
  stage.append(hud, tools, hint)

  const learn = h('article', { class: 'learn', html: mathHtml(f.learn) })
  const idx = FRACTALS.indexOf(f)
  const next = FRACTALS[(idx + 1) % FRACTALS.length]
  learn.append(
    h('a', { class: 'next-plate', href: `#/${next.id}`, style: `--field:${next.field};--on-field:${next.onField}` }, h('small', {}, 'Next fractal'), h('strong', {}, next.name)),
  )

  const panel = h(
    'aside',
    { class: 'panel' },
    h('div', { class: 'panel-section intro' }, h('p', { class: 'lede', html: mathHtml(f.tagline) }), h('p', { class: 'meta' }, `${f.discoverer}, ${f.year}`)),
    h('div', { class: 'panel-section' }, h('h2', { class: 'section-title' }, 'Play with it'), controls),
    h('div', { class: 'panel-section' }, h('h2', { class: 'section-title' }, 'By the numbers'), stats),
    h('div', { class: 'panel-section learn-section' }, h('h2', { class: 'section-title' }, 'How it works'), learn),
  )
  const page = h('section', { class: 'fractal-page', style: `--field:${f.field};--on-field:${f.onField};--accent:${f.accent}` }, stage, panel)
  view.append(page)

  // hide the hint after the first interaction
  const hideHint = () => hint.classList.add('gone')
  stage.addEventListener('pointerdown', hideHint, { once: true })
  stage.addEventListener('wheel', hideHint, { once: true, passive: true })

  const dispose = f.mount({
    stage,
    controls,
    stats,
    params,
    setExport: (fn) => (exportFn = fn),
    setReset: (fn) => (resetFn = fn),
  })
  return dispose
}

const ICONS = {
  reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>',
  expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>',
}

window.addEventListener('hashchange', route)
route()
