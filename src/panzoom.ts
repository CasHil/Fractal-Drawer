/**
 * Pan & zoom for a 2D "world" shown in an element.
 * View is described by a centre (cx, cy) in world units and `scale` = world units per CSS pixel.
 * World y points up (like the complex plane).
 */
export interface View {
  cx: number
  cy: number
  scale: number
}

export interface PanZoomOpts {
  view: View
  minScale?: number
  maxScale?: number
  onChange: (v: View, interacting: boolean) => void
  onHover?: (x: number, y: number, inside: boolean) => void
  /** A click (pointer down + up without dragging). */
  onTap?: (x: number, y: number, e: PointerEvent) => void
  onMinScale?: () => void
}

export class PanZoom {
  view: View
  private el: HTMLElement
  private o: PanZoomOpts
  private pointers = new Map<number, { x: number; y: number }>()
  private moved = 0
  private anim = 0
  private idleTimer = 0
  private disposeFns: (() => void)[] = []

  constructor(el: HTMLElement, o: PanZoomOpts) {
    this.el = el
    this.o = o
    this.view = { ...o.view }
    const on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      el.addEventListener(t, f as EventListener, opts)
      this.disposeFns.push(() => el.removeEventListener(t, f as EventListener, opts))
    }
    el.style.touchAction = 'none'
    on('pointerdown', (e) => this.down(e))
    on('pointermove', (e) => this.move(e))
    on('pointerup', (e) => this.up(e))
    on('pointercancel', (e) => this.up(e))
    on('pointerleave', () => this.o.onHover?.(0, 0, false))
    on('wheel', (e) => this.wheel(e), { passive: false })
    on('dblclick', (e) => {
      if ((e.target as Element).closest('button, a, input, select, .no-pan')) return
      const p = this.local(e)
      this.animateZoomAt(p.x, p.y, e.shiftKey ? 2 : 0.5)
    })
  }

  dispose() {
    cancelAnimationFrame(this.anim)
    this.disposeFns.forEach((f) => f())
  }

  local(e: { clientX: number; clientY: number }) {
    const r = this.el.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }
  }

  toWorld(x: number, y: number) {
    const r = this.el.getBoundingClientRect()
    return {
      x: this.view.cx + (x - r.width / 2) * this.view.scale,
      y: this.view.cy - (y - r.height / 2) * this.view.scale,
    }
  }

  set(v: View, interacting = false) {
    const min = this.o.minScale ?? 0
    const max = this.o.maxScale ?? Infinity
    if (v.scale < min) {
      v.scale = min
      this.o.onMinScale?.()
    }
    v.scale = Math.min(max, v.scale)
    this.view = v
    this.o.onChange(this.view, interacting)
    clearTimeout(this.idleTimer)
    if (interacting) this.idleTimer = window.setTimeout(() => this.o.onChange(this.view, false), 160)
  }

  /** Zoom by `factor` (<1 zooms in) keeping the world point under (x, y) fixed. */
  zoomAt(x: number, y: number, factor: number, interacting = true) {
    const before = this.toWorld(x, y)
    const scale = Math.min(this.o.maxScale ?? Infinity, Math.max(this.o.minScale ?? 0, this.view.scale * factor))
    const r = this.el.getBoundingClientRect()
    const cx = before.x - (x - r.width / 2) * scale
    const cy = before.y + (y - r.height / 2) * scale
    if (scale === this.o.minScale) this.o.onMinScale?.()
    this.set({ cx, cy, scale }, interacting)
  }

  animateZoomAt(x: number, y: number, factor: number) {
    const target = this.toWorld(x, y)
    const r = this.el.getBoundingClientRect()
    const scale = Math.max(this.o.minScale ?? 0, this.view.scale * factor)
    // Keep the clicked point under the cursor while zooming.
    this.animateTo({ cx: target.x - (x - r.width / 2) * scale, cy: target.y + (y - r.height / 2) * scale, scale }, 450)
  }

  animateTo(end: View, ms = 900) {
    cancelAnimationFrame(this.anim)
    const start = { ...this.view }
    const min = this.o.minScale ?? 0
    end = { ...end, scale: Math.max(min, end.scale) }
    const t0 = performance.now()
    const ls0 = Math.log(start.scale)
    const ls1 = Math.log(end.scale)
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      const scale = Math.exp(ls0 + (ls1 - ls0) * e)
      // Interpolate the centre so that it moves at a constant rate in screen space.
      const k = Math.abs(ls1 - ls0) < 1e-9 ? e : (start.scale - scale) / (start.scale - end.scale)
      this.view = {
        cx: start.cx + (end.cx - start.cx) * k,
        cy: start.cy + (end.cy - start.cy) * k,
        scale,
      }
      this.o.onChange(this.view, t < 1)
      if (t < 1) this.anim = requestAnimationFrame(step)
    }
    this.anim = requestAnimationFrame(step)
  }

  private down(e: PointerEvent) {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    if ((e.target as Element).closest('button, a, input, select, .no-pan')) return
    cancelAnimationFrame(this.anim)
    this.el.setPointerCapture(e.pointerId)
    const p = this.local(e)
    this.pointers.set(e.pointerId, { x: p.x, y: p.y })
    if (this.pointers.size === 1) this.moved = 0
    this.el.classList.add('grabbing')
  }

  private move(e: PointerEvent) {
    const p = this.local(e)
    const prev = this.pointers.get(e.pointerId)
    if (!prev) {
      this.o.onHover?.(p.x, p.y, true)
      return
    }
    if (this.pointers.size === 1) {
      const dx = p.x - prev.x
      const dy = p.y - prev.y
      this.moved += Math.abs(dx) + Math.abs(dy)
      prev.x = p.x
      prev.y = p.y
      if (this.moved > 3) {
        this.set({ cx: this.view.cx - dx * this.view.scale, cy: this.view.cy + dy * this.view.scale, scale: this.view.scale }, true)
      }
      this.o.onHover?.(p.x, p.y, true)
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      const midBefore = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const distBefore = Math.hypot(a.x - b.x, a.y - b.y)
      prev.x = p.x
      prev.y = p.y
      const midAfter = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const distAfter = Math.hypot(a.x - b.x, a.y - b.y)
      this.moved += 10
      // pan with midpoint, zoom about midpoint
      this.view = {
        cx: this.view.cx - (midAfter.x - midBefore.x) * this.view.scale,
        cy: this.view.cy + (midAfter.y - midBefore.y) * this.view.scale,
        scale: this.view.scale,
      }
      this.zoomAt(midAfter.x, midAfter.y, distBefore / Math.max(1, distAfter))
    }
  }

  private up(e: PointerEvent) {
    if (!this.pointers.has(e.pointerId)) return
    this.pointers.delete(e.pointerId)
    if (this.pointers.size === 0) {
      this.el.classList.remove('grabbing')
      if (this.moved <= 3 && e.type === 'pointerup') {
        const p = this.local(e)
        this.o.onTap?.(p.x, p.y, e)
      }
    }
  }

  private wheel(e: WheelEvent) {
    e.preventDefault()
    cancelAnimationFrame(this.anim)
    const p = this.local(e)
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
    this.zoomAt(p.x, p.y, Math.exp(Math.max(-1, Math.min(1, dy * 0.0018))))
  }
}
