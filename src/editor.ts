import { ArrowUpRight, Square, Circle, Pencil, Type, Scan, Crop } from 'lucide'

export const tools = { Arrow: ArrowUpRight, Box: Square, Circle, Draw: Pencil, Text: Type, Redact: Scan, Crop }
type Tool = keyof typeof tools
type Point = { x: number; y: number }
type Mark = { tool: Tool; color: string; points: Point[]; size: number; text?: string }

function rect(points: Point[]) {
  const a = points[0], b = points.at(-1)!
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}

function paint(ctx: CanvasRenderingContext2D, mark: Mark) {
  const { tool, color, points, size } = mark
  const a = points[0], b = points.at(-1)!
  const { x, y, w, h } = rect(points)
  ctx.lineWidth = 3 * size
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.fillStyle = ctx.strokeStyle = color
  ctx.setLineDash([])
  ctx.beginPath()
  switch (tool) {
    case 'Crop':
      ctx.setLineDash([6 * size, 4 * size])
      ctx.strokeStyle = '#2380ff'
      ctx.strokeRect(x, y, w, h)
      return
    case 'Redact':
      ctx.fillStyle = '#000'
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2)
      return
    case 'Text':
      ctx.font = 'bold ' + 22 * size + 'px sans-serif'
      ctx.textBaseline = 'top'
      ctx.strokeStyle = '#fff'
      ctx.strokeText(mark.text!, a.x, a.y)
      ctx.fillText(mark.text!, a.x, a.y)
      return
    case 'Box': ctx.rect(x, y, w, h); break
    case 'Circle': ctx.ellipse(x + w/2, y + h/2, w/2, h/2, 0, 0, Math.PI*2); break
    case 'Draw':
      ctx.moveTo(a.x, a.y)
      for (const p of points) ctx.lineTo(p.x, p.y)
      break
    case 'Arrow': {
      const angle = Math.atan2(b.y - a.y, b.x - a.x)
      const length = Math.min(18 * size, Math.hypot(w, h) * .55)
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      for (const delta of [-.48, .48]) {
        ctx.moveTo(b.x, b.y)
        ctx.lineTo(b.x - length * Math.cos(angle + delta), b.y - length * Math.sin(angle + delta))
      }
    }
  }
  ctx.stroke()
}

export class Editor {
  tool: Tool = 'Arrow'
  color = '#e12b36'
  private marks: Mark[] = []
  private future: Mark[] = []
  private drag?: { id: number; mark: Mark }
  private base: HTMLCanvasElement
  private offset: Point = { x: 0, y: 0 }
  constructor(public canvas: HTMLCanvasElement, image: HTMLCanvasElement, private changed: () => void) {
    this.base = image
    this.render()
    canvas.onpointerdown = e => {
      if (this.drag || e.button !== 0 || !e.isPrimary) return
      canvas.focus({ preventScroll: true })
      const p = this.point(e)
      const mark: Mark = { tool: this.tool, color: this.color, size: canvas.width / canvas.clientWidth, points: [p] }
      if (this.tool === 'Text') {
        const value = window.prompt('Annotation text')?.trim().slice(0, 120)
        if (value) this.commit({ ...mark, text: value })
        return
      }
      canvas.setPointerCapture(e.pointerId)
      this.drag = { id: e.pointerId, mark }
    }
    canvas.onpointermove = e => {
      if (this.drag?.id !== e.pointerId) return
      const { mark } = this.drag
      if (mark.tool !== 'Draw') mark.points.length = 1
      if (mark.points.length < 5000) mark.points.push(this.point(e))
      this.render()
    }
    canvas.onpointerup = e => {
      if (this.drag?.id !== e.pointerId) return
      const { mark } = this.drag
      this.drag = undefined
      mark.points.push(this.point(e))
      const { w, h } = rect(mark.points)
      if (mark.tool === 'Crop' && (w < 12 || h < 12)) return this.render()
      this.commit(mark)
    }
    canvas.onlostpointercapture = () => {
      if (this.drag) { this.drag = undefined; this.render() }
    }
  }
  private point(e: PointerEvent) {
    const box = this.canvas.getBoundingClientRect()
    return {
      x: this.offset.x + Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * this.canvas.width),
      y: this.offset.y + Math.round(Math.min(1, Math.max(0, (e.clientY - box.top) / box.height)) * this.canvas.height)
    }
  }
  private commit(mark: Mark) {
    this.marks.push(mark)
    this.future = []
    this.render()
    this.changed()
  }
  get canUndo() { return !!this.marks.length }
  get canRedo() { return !!this.future.length }
  undo() { if (this.canUndo) this.future.push(this.marks.pop()!); this.render(); this.changed() }
  redo() { if (this.canRedo) this.marks.push(this.future.pop()!); this.render(); this.changed() }
  clear() { this.future.push(...this.marks.reverse()); this.marks = []; this.render(); this.changed() }
  private render() {
    const crop = this.marks.slice().reverse().find(m => m.tool === 'Crop')
    const { x, y, w, h } = crop ? rect(crop.points) : { x: 0, y: 0, w: this.base.width, h: this.base.height }
    this.offset = { x, y }
    const canvas = this.canvas
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, -x, -y)
    ctx.clearRect(x, y, w, h)
    ctx.drawImage(this.base, 0, 0)
    for (const m of this.marks) if (m.tool !== 'Crop') paint(ctx, m)
    if (this.drag) paint(ctx, this.drag.mark)
  }
  flatten() {
    this.drag = undefined
    this.render()
    return new Promise<Blob>((resolve, reject) => this.canvas.toBlob(blob => blob ? resolve(blob) : reject(), 'image/png'))
  }
}
