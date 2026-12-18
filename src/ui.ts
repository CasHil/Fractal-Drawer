import katex from 'katex'

/** Tiny DOM helper. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | boolean | undefined> = {},
  ...children: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue
    if (k === 'class') el.className = String(v)
    else if (k === 'html') el.innerHTML = String(v)
    else el.setAttribute(k, v === true ? '' : String(v))
  }
  for (const c of children) if (c != null) el.append(c)
  return el
}

/** Render `$…$` and `$$…$$` math inside a trusted HTML string with KaTeX. */
export function mathHtml(src: string): string {
  return src
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => katex.renderToString(tex, { displayMode: true, throwOnError: false }))
    .replace(/\$([^$\n]+?)\$/g, (_, tex) => katex.renderToString(tex, { displayMode: false, throwOnError: false }))
}

export function group(parent: HTMLElement, title: string): HTMLElement {
  const body = h('div', { class: 'group-body' })
  parent.append(h('section', { class: 'group' }, h('h3', {}, title), body))
  return body
}

export interface SliderOpts {
  label: string
  min: number
  max: number
  step: number
  value: number
  format?: (v: number) => string
  hint?: string
}

export interface Slider {
  el: HTMLElement
  input: HTMLInputElement
  set(v: number, silent?: boolean): void
  get(): number
}

export function slider(parent: HTMLElement, o: SliderOpts, onInput: (v: number) => void): Slider {
  const fmt = o.format ?? ((v: number) => String(v))
  const out = h('output', {}, fmt(o.value))
  const input = h('input', { type: 'range', min: o.min, max: o.max, step: o.step, value: o.value, 'aria-label': o.label })
  const paint = () => {
    const t = (Number(input.value) - o.min) / (o.max - o.min)
    input.style.setProperty('--fill', `${(t * 100).toFixed(2)}%`)
  }
  input.addEventListener('input', () => {
    const v = Number(input.value)
    out.textContent = fmt(v)
    paint()
    onInput(v)
  })
  paint()
  const el = h('label', { class: 'control slider' }, h('span', { class: 'control-head' }, h('span', {}, o.label), out), input)
  if (o.hint) el.append(h('small', { html: mathHtml(o.hint) }))
  parent.append(el)
  return {
    el,
    input,
    get: () => Number(input.value),
    set(v, silent = true) {
      input.value = String(v)
      out.textContent = fmt(Number(input.value))
      paint()
      if (!silent) onInput(Number(input.value))
    },
  }
}

export interface Segmented<T extends string> {
  el: HTMLElement
  set(v: T, silent?: boolean): void
}

export function segmented<T extends string>(
  parent: HTMLElement,
  label: string,
  options: { value: T; label: string }[],
  value: T,
  onChange: (v: T) => void,
): Segmented<T> {
  const wrap = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label })
  const buttons = options.map((o) => {
    const b = h('button', { type: 'button', role: 'radio' }, o.label)
    b.addEventListener('click', () => api.set(o.value, false))
    wrap.append(b)
    return b
  })
  const el = h('div', { class: 'control' }, h('span', { class: 'control-head' }, h('span', {}, label)), wrap)
  parent.append(el)
  const api: Segmented<T> = {
    el,
    set(v, silent = true) {
      options.forEach((o, i) => {
        buttons[i].classList.toggle('active', o.value === v)
        buttons[i].setAttribute('aria-checked', String(o.value === v))
      })
      if (!silent) onChange(v)
    },
  }
  api.set(value)
  return api
}

export function select(
  parent: HTMLElement,
  label: string,
  options: { value: string; label: string }[],
  value: string,
  onChange: (v: string) => void,
): HTMLSelectElement {
  const sel = h('select', { 'aria-label': label })
  for (const o of options) sel.append(h('option', { value: o.value, selected: o.value === value }, o.label))
  sel.addEventListener('change', () => onChange(sel.value))
  parent.append(h('label', { class: 'control' }, h('span', { class: 'control-head' }, h('span', {}, label)), sel))
  return sel
}

export interface Toggle {
  el: HTMLElement
  set(v: boolean, silent?: boolean): void
  get(): boolean
}

export function toggle(parent: HTMLElement, label: string, value: boolean, onChange: (v: boolean) => void): Toggle {
  const input = h('input', { type: 'checkbox', role: 'switch', checked: value })
  input.addEventListener('change', () => onChange(input.checked))
  const el = h('label', { class: 'control toggle' }, h('span', {}, label), input)
  parent.append(el)
  return {
    el,
    get: () => input.checked,
    set(v, silent = true) {
      input.checked = v
      if (!silent) onChange(v)
    },
  }
}

export function buttons(
  parent: HTMLElement,
  items: { label: string; onClick: () => void; primary?: boolean; title?: string }[],
): HTMLButtonElement[] {
  const row = h('div', { class: 'button-row' })
  const out = items.map((it) => {
    const b = h('button', { type: 'button', class: it.primary ? 'btn primary' : 'btn', title: it.title }, it.label)
    b.addEventListener('click', it.onClick)
    row.append(b)
    return b
  })
  parent.append(row)
  return out
}

/** A key/value readout that can be updated cheaply. */
export function readout(parent: HTMLElement): (rows: [string, string][]) => void {
  const dl = h('dl', { class: 'readout' })
  parent.append(dl)
  let last = ''
  return (rows) => {
    const html = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')
    if (html !== last) {
      dl.innerHTML = html
      last = html
    }
  }
}

/**
 * Keep a canvas sized to its container at device-pixel resolution.
 * Calls `onResize` (with CSS-pixel size) whenever it changes.
 */
export function autoSize(
  canvas: HTMLCanvasElement,
  container: HTMLElement,
  onResize: (w: number, h: number, dpr: number) => void,
  dprCap = 2,
): () => void {
  const ro = new ResizeObserver(() => {
    const r = container.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap)
    const w = Math.max(1, Math.round(r.width))
    const hh = Math.max(1, Math.round(r.height))
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(hh * dpr)
    canvas.style.width = `${w}px`
    canvas.style.height = `${hh}px`
    onResize(w, hh, dpr)
  })
  ro.observe(container)
  return () => ro.disconnect()
}

export function fmtNum(v: number, digits = 3): string {
  if (!isFinite(v)) return '∞'
  const a = Math.abs(v)
  if (a !== 0 && (a >= 1e7 || a < 1e-4)) return v.toExponential(digits - 1).replace('e+', 'e')
  return v.toLocaleString('en-US', { maximumFractionDigits: digits })
}

export function fmtInt(v: number): string {
  if (v >= 1e15) return v.toExponential(3).replace('e+', '×10^')
  return Math.round(v).toLocaleString('en-US')
}

export function toast(stage: HTMLElement, msg: string) {
  let t = stage.querySelector<HTMLElement>('.toast')
  if (!t) {
    t = h('div', { class: 'toast', role: 'status' })
    stage.append(t)
  }
  t.textContent = msg
  t.classList.add('show')
  clearTimeout(Number(t.dataset.timer))
  t.dataset.timer = String(window.setTimeout(() => t!.classList.remove('show'), 2600))
}

export function downloadCanvas(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (!blob) return
    const a = h('a', { href: URL.createObjectURL(blob), download: `${name}.png` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  })
}
