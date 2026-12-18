import { FRACTALS } from './fractals'
import { h, mathHtml } from './ui'

export function renderHome(view: HTMLElement): () => void {
  const cards = h('div', { class: 'cards' })
  const thumbs: [HTMLCanvasElement, (c: HTMLCanvasElement) => void][] = []
  FRACTALS.forEach((f, i) => {
    const c = h('canvas', { width: 480, height: 300, 'aria-hidden': 'true' })
    thumbs.push([c, f.thumbnail])
    cards.append(
      h(
        'a',
        { class: 'card', href: `#/${f.id}`, style: `--accent:${f.accent}` },
        h('div', { class: 'thumb' }, c),
        h(
          'div',
          { class: 'card-body' },
          h('span', { class: 'card-step' }, String(i + 1).padStart(2, '0')),
          h('h3', {}, f.name),
          h('p', { html: mathHtml(f.tagline) }),
          h('div', { class: 'card-meta' }, h('span', {}, `${f.discoverer}, ${f.year}`), h('span', { class: 'dim' }, `D ${f.dimension}`)),
        ),
      ),
    )
  })

  const intro = h('section', {
    class: 'home-learn',
    html: mathHtml(`
<div class="cols">
  <div>
    <h2>What is a fractal?</h2>
    <p>A fractal is a shape that looks just as detailed however far you zoom in. Many fractals are <strong>self-similar</strong>: small parts are copies of the whole. Most are built by repeating a very simple rule over and over.</p>
    <p>Nature is full of them: ferns, broccoli, river deltas, lightning, blood vessels and coastlines all repeat their patterns across scales. The word itself was coined by Benoit Mandelbrot in 1975, from the Latin <em>fractus</em>, "broken".</p>
  </div>
  <div>
    <h2>Dimensions that aren't whole numbers</h2>
    <p>Shrink a shape by a factor $s$ and count how many copies $N$ you need to rebuild it. For ordinary shapes $N = s^D$, where $D$ is the dimension: halve a square and you need $4 = 2^2$ copies. Fractals obey the same rule, but $D$ comes out as a fraction:</p>
    $$D = \\frac{\\log N}{\\log s}$$
  </div>
</div>
<table class="dim-table">
  <thead><tr><th>Shape</th><th>Copies $N$</th><th>Scale $s$</th><th>Dimension $D$</th></tr></thead>
  <tbody>
    <tr><td>Line segment</td><td>3</td><td>3</td><td>1</td></tr>
    <tr><td><a href="#/koch">Koch curve</a></td><td>4</td><td>3</td><td>1.262</td></tr>
    <tr><td><a href="#/sierpinski">Sierpiński triangle</a></td><td>3</td><td>2</td><td>1.585</td></tr>
    <tr><td>Square</td><td>9</td><td>3</td><td>2</td></tr>
    <tr><td><a href="#/menger">Menger sponge</a></td><td>20</td><td>3</td><td>2.727</td></tr>
    <tr><td>Cube</td><td>27</td><td>3</td><td>3</td></tr>
  </tbody>
</table>
<p class="muted">The Mandelbrot and Julia sets are not exactly self-similar, so they don't fit this table, but they are fractals too: the boundary of the Mandelbrot set has dimension 2.</p>
`),
  })

  view.append(
    h(
      'section',
      { class: 'hero' },
      h('p', { class: 'eyebrow' }, 'An interactive guide'),
      h('h1', {}, 'Infinite detail from ', h('span', { class: 'grad' }, 'simple rules')),
      h('p', { class: 'hero-sub' }, 'Build, zoom and play with five famous fractals. Each one comes with the ideas and the maths behind it, explained step by step.'),
      h('div', { class: 'hero-cta' }, h('a', { class: 'btn primary big', href: '#/sierpinski' }, 'Start with the Sierpiński triangle'), h('a', { class: 'btn big', href: '#/mandelbrot' }, 'Jump into the Mandelbrot set')),
    ),
    cards,
    intro,
    h('footer', { class: 'footer' }, 'Made for curious minds · ', h('a', { href: 'https://github.com/CasHil/Fractal-Drawer', target: '_blank', rel: 'noopener' }, 'Source on GitHub')),
  )

  // draw thumbnails without blocking first paint
  let i = 0
  let handle = 0
  const next = () => {
    if (i >= thumbs.length) return
    const [c, draw] = thumbs[i++]
    draw(c)
    c.classList.add('ready')
    handle = window.setTimeout(next, 0)
  }
  handle = window.setTimeout(next, 30)
  return () => clearTimeout(handle)
}
