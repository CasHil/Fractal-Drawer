# Fractal Drawer

An interactive playground for learning about fractals, live at **https://fractals.cashil.dev**.

| Fractal | What you can do |
| --- | --- |
| Sierpiński triangle | Build it step by step, zoom forever, play the chaos game, find it in Pascal's triangle |
| Koch snowflake | Grow it with animated steps, compare perimeter (→ ∞) with area (→ 8/5), change the spike angle |
| Mandelbrot set | GPU-rendered deep zoom, famous locations, live orbit of any point, jump to its Julia set |
| Julia sets | Pick *c* on a Mandelbrot mini-map, presets, animate *c*, see when the set shatters into dust |
| Menger sponge | Ray-marched 3D sponge up to level 6, cut it open, fly inside, volume vs surface table |

Each page has a **Learn** section with the recipe, the maths (rendered with KaTeX), the fractal dimension and some history.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and build to dist/
```

Plain TypeScript + Vite, no framework. WebGL for the Mandelbrot, Julia and Menger renderers, Canvas 2D for the rest.

## Deployment

Every push to `main` builds the site and deploys it to GitHub Pages (`.github/workflows/deploy.yml`).
The custom domain comes from `public/CNAME` (`fractals.cashil.dev`).

One-time setup:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. At your DNS provider for `cashil.dev`, add a `CNAME` record: `fractals` → `cashil.github.io`.
3. Back in **Settings → Pages**, once the domain check passes, tick **Enforce HTTPS**.
