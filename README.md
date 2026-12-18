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
pnpm install
pnpm run dev      # http://localhost:5173
pnpm run build    # type-check and build to dist/
```

Plain TypeScript + Vite, no framework. WebGL for the Mandelbrot, Julia and Menger renderers, Canvas 2D for the rest.
The look is described in `DESIGN.md`, the audience and purpose in `PRODUCT.md`.

## Deployment

The site is a Cloudflare Pages project, `fractals`, deployed with wrangler from your own machine. CI builds only PR previews: `.github/workflows/proof.yml` runs the shared cashil.dev proof (a preview at `pr-<n>.fractals-g9d.pages.dev`, before/after screenshots and a clip per criterion in the PR description). It needs the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repo secrets. Going live stays a local step:

```bash
pnpm exec wrangler login           # once per machine
pnpm run deploy                    # from a clean, up-to-date main: build and upload to staging, prints the staging URL
pnpm run deploy -- --promote       # put that same build live
pnpm run deploy -- --preview       # preview from any branch
```

The first `pnpm run deploy` creates the Pages project. Then add the custom domain once:
Cloudflare dashboard → Workers & Pages → `fractals` → Custom domains → `fractals.cashil.dev`.
