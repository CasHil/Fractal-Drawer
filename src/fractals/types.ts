export interface MountContext {
  /** The element holding the canvas(es). Fills the visual area. */
  stage: HTMLElement
  /** Where controls are rendered. */
  controls: HTMLElement
  /** Live numbers ("By the numbers") area. */
  stats: HTMLElement
  /** Query parameters from the URL hash (e.g. #/julia?c=0.3,0.5). */
  params: URLSearchParams
  /** Called by the module to register a PNG export. */
  setExport(fn: () => HTMLCanvasElement): void
  /** Called by the module to register a reset-view action. */
  setReset(fn: () => void): void
}

export interface Fractal {
  id: string
  name: string
  /** One-line description for cards. */
  tagline: string
  year: string
  discoverer: string
  /** Hausdorff / similarity dimension shown as a chip, e.g. "≈ 1.585". */
  dimension: string
  /** Label for the dimension figure, when it isn't the plain fractal dimension. */
  dimensionLabel?: string
  /** Interaction hint shown on the stage. */
  hint: string
  /** The fractal's colour plate: the stage ground and its identity colour. */
  field: string
  /** Text and line colour that reads on the field. */
  onField: string
  /** The identity colour darkened enough to use as text on paper. */
  accent: string
  /** Learning content: trusted HTML with $…$ math. */
  learn: string
  mount(ctx: MountContext): () => void
  /** Small preview drawn on the home page. */
  thumbnail(canvas: HTMLCanvasElement): void
}
