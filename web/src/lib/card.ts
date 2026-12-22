// Renders the shareable adoption / fundraising card on a canvas (client-side, no server cost).
import type { Box } from '../ml/image'

export type CardOpts = {
  bitmap: ImageBitmap
  box: Box
  petName: string
  tagline: string
  shelter: string
  watermark: boolean
  scale: 1 | 2 // 1 = 540x675 preview/free, 2 = 1080x1350 HD
}

export function drawCard(canvas: HTMLCanvasElement, o: CardOpts): void {
  const W = 540 * o.scale
  const H = 675 * o.scale
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const s = o.scale
  ctx.fillStyle = '#fbf8f4'
  ctx.fillRect(0, 0, W, H)

  // photo area (cover-fit the chosen crop into a 4:5-ish window)
  const ph = 500 * s
  const src = o.box
  const target = W / ph
  let { x, y, w, h } = src
  if (w / h > target) {
    const nw = h * target
    x += (w - nw) / 2
    w = nw
  } else {
    const nh = w / target
    y += (h - nh) / 2
    h = nh
  }
  ctx.drawImage(o.bitmap, x, y, w, h, 0, 0, W, ph)

  ctx.fillStyle = '#23201c'
  ctx.font = `700 ${34 * s}px system-ui, sans-serif`
  ctx.fillText(o.petName || 'Your pet', 24 * s, ph + 52 * s, W - 48 * s)
  ctx.fillStyle = '#6d665e'
  ctx.font = `${18 * s}px system-ui, sans-serif`
  ctx.fillText(o.tagline, 24 * s, ph + 88 * s, W - 48 * s)
  ctx.fillStyle = '#d9622b'
  ctx.font = `600 ${16 * s}px system-ui, sans-serif`
  ctx.fillText(o.shelter ? `via ${o.shelter} · PawBoost` : 'PawBoost', 24 * s, ph + 132 * s, W - 48 * s)

  if (o.watermark) {
    ctx.save()
    ctx.globalAlpha = 0.28
    ctx.fillStyle = '#ffffff'
    ctx.font = `800 ${46 * s}px system-ui, sans-serif`
    ctx.translate(W / 2, ph / 2)
    ctx.rotate(-Math.PI / 8)
    ctx.textAlign = 'center'
    for (let i = -2; i <= 2; i++) ctx.fillText('PAWBOOST PREVIEW', 0, i * 110 * s)
    ctx.restore()
  }
}
