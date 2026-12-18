# Design

## World

Each fractal owns one solid colour **plate**, like a set of colour-study cards. Paper and ink everywhere else. No glow, gradients, glass or neon.

| Fractal | Plate (`field`) | Text on plate | Accent on paper |
| --- | --- | --- | --- |
| Sierpiński triangle | `#F2B705` marigold | ink | `#8A5D00` |
| Koch snowflake | `#E4472B` vermilion | ink | `#B3321A` |
| Mandelbrot set | `#1D3FBB` cobalt | paper | `#1D3FBB` |
| Julia sets | `#0E7A64` viridian | paper | `#0B6654` |
| Menger sponge | `#8E2A6B` plum | paper | `#8E2A6B` |

Neutrals: paper `#F5F4EF`, paper-2 `#EBE9E1`, ink `#16161A`, ink-2 `#44444C`, ink-3 `#6B6B73`; rules are ink at 14% / 32%, structural rules are solid 1px ink.

The escape-time palettes (`src/fractals/escape.ts`) fade from the plate colour far outside the set into bands made from the same five colours, so the rendered image sits on its plate.

## Type

- **Schibsted Grotesk** (variable): frame, headings (800, tracking -0.02 to -0.04em), controls.
- **Source Serif 4** (variable): reading column, ledes, explanations. 17-18px, line-height 1.6, max 70ch.
- **KaTeX** for maths. No monospace in the UI.

## Components

- Stage: full-bleed plate colour; title set large on the plate top-left; paper icon buttons top-right; plain hint text bottom-left.
- Panel: paper, sections split by hairlines, section titles in 22px grotesk 800.
- Controls: ink-outlined segmented controls (active = solid ink), ink slider track with a plate-coloured thumb, toggles filled with the plate colour, ink primary buttons.
- Home: five plates side by side that widen on hover (flex-grow, `cubic-bezier(0.16, 1, 0.3, 1)`); stacked rows on phones.

## Motion

One expo ease-out (`--ease-out`) for everything; plates widening on the home page is the signature move. Respect `prefers-reduced-motion`.
