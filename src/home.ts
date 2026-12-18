import { FRACTALS } from './fractals'
import { h, mathHtml } from './ui'

export function renderHome(view: HTMLElement): () => void {
  const plates = h('nav', { class: 'plates', 'aria-label': 'Choose a fractal' })
  const thumbs: [HTMLCanvasElement, (c: HTMLCanvasElement) => void][] = []
  for (const f of FRACTALS) {
    const c = h('canvas', { width: 480, height: 600, 'aria-hidden': 'true' })
    thumbs.push([c, f.thumbnail])
    plates.append(
      h(
        'a',
        { class: 'plate', href: `#/${f.id}`, style: `--field:${f.field};--on-field:${f.onField}` },
        c,
        h('span', { class: 'plate-dim' }, h('small', {}, f.dimensionLabel ?? 'Fractal dimension'), f.dimension),
        h(
          'span',
          { class: 'plate-text' },
          h('strong', {}, f.name),
          h('span', { class: 'plate-tag', html: mathHtml(f.tagline) }),
          h('small', {}, `${f.discoverer}, ${f.year}`),
        ),
      ),
    )
  }

  const learn = h('section', {
    class: 'home-read',
    html: mathHtml(`
<h2>What is a fractal?</h2>
<p>A fractal is a shape that stays just as detailed however far you zoom in. Many fractals are <strong>self-similar</strong>: small parts are copies of the whole. Almost all of them come from repeating one very simple rule, over and over.</p>
<p>Nature is full of them. Ferns, broccoli, river deltas, lightning, blood vessels and coastlines all repeat their patterns across scales. Benoit Mandelbrot coined the word in 1975, from the Latin <em>fractus</em>, "broken".</p>

<h2>Dimensions that aren't whole numbers</h2>
<p>Shrink a shape by a factor $s$ and count how many copies $N$ you need to rebuild it. For ordinary shapes, $N = s^D$ where $D$ is the dimension: halve a square and you need $4 = 2^2$ copies. Fractals follow the same rule, but $D$ comes out as a fraction.</p>
$$D = \\frac{\\log N}{\\log s}$$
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
<p class="note">The Mandelbrot and Julia sets are not exactly self-similar, so they don't fit this table. They are fractals all the same: the edge of the Mandelbrot set has dimension 2.</p>

<h2>Where to start</h2>
<p>The plates above run from the simplest rule to the richest. The <a href="#/sierpinski">Sierpiński triangle</a> and <a href="#/koch">Koch snowflake</a> need nothing more than cutting and gluing. The <a href="#/mandelbrot">Mandelbrot set</a> and <a href="#/julia">Julia sets</a> use complex numbers, explained as you go. The <a href="#/menger">Menger sponge</a> takes the idea into three dimensions.</p>
`),
  })

  view.append(
    h(
      'section',
      { class: 'hero' },
      h('h1', {}, 'Five simple rules.', h('br'), 'Infinite detail.'),
      h(
        'div',
        { class: 'hero-side' },
        h('p', {}, 'Build, zoom into and play with five famous fractals. Each one explains its own recipe, its maths and its history, one step at a time.'),
        h('a', { class: 'btn primary big', href: '#/sierpinski' }, 'Start with the Sierpiński triangle'),
      ),
    ),
    plates,
    learn,
    h('footer', { class: 'footer' }, h('span', {}, 'Fractal Drawer'), h('a', { href: 'https://github.com/CasHil/Fractal-Drawer', target: '_blank', rel: 'noopener' }, 'Source on GitHub')),
  )

  // Draw thumbnails one by one so the first paint isn't blocked.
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
