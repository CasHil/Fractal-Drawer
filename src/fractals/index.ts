import { sierpinski } from './sierpinski'
import { koch } from './koch'
import { mandelbrot } from './mandelbrot'
import { julia } from './julia'
import { menger } from './menger'
import type { Fractal } from './types'

/** Ordered roughly from simplest to most advanced. */
export const FRACTALS: Fractal[] = [sierpinski, koch, mandelbrot, julia, menger]
