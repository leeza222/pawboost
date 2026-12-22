// Mirrors ml/embed.py load_image(): RGB -> squash-resize to 224x224 (bilinear) -> float 0..1, CHW.
// ImageNet normalisation lives inside the ONNX graph.

export const IMG_SIZE = 224

export async function fileToBitmap(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: 'from-image' })
}

/** Crop region in source pixels (defaults to whole image). */
export type Box = { x: number; y: number; w: number; h: number }

export function bitmapToTensorData(src: ImageBitmap, box?: Box): Float32Array {
  const b = box ?? { x: 0, y: 0, w: src.width, h: src.height }
  const canvas = new OffscreenCanvas(IMG_SIZE, IMG_SIZE)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'medium'
  ctx.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, IMG_SIZE, IMG_SIZE)
  const { data } = ctx.getImageData(0, 0, IMG_SIZE, IMG_SIZE)
  const plane = IMG_SIZE * IMG_SIZE
  const out = new Float32Array(3 * plane)
  for (let i = 0; i < plane; i++) {
    out[i] = data[i * 4] / 255
    out[plane + i] = data[i * 4 + 1] / 255
    out[2 * plane + i] = data[i * 4 + 2] / 255
  }
  return out
}

/** Candidate crops for Photo Coach: full frame + centred/rule-of-thirds 4:5 and 1:1 crops. */
export function candidateCrops(w: number, h: number): { label: string; box: Box }[] {
  const out: { label: string; box: Box }[] = [{ label: 'original', box: { x: 0, y: 0, w, h } }]
  const add = (label: string, aspect: number, fx: number, fy: number, scale = 1) => {
    let cw = w * scale
    let ch = cw / aspect
    if (ch > h * scale) {
      ch = h * scale
      cw = ch * aspect
    }
    const x = Math.min(Math.max(0, w * fx - cw / 2), w - cw)
    const y = Math.min(Math.max(0, h * fy - ch / 2), h - ch)
    out.push({ label, box: { x, y, w: cw, h: ch } })
  }
  add('square, centred', 1, 0.5, 0.5)
  add('portrait 4:5', 0.8, 0.5, 0.45)
  add('square, tight', 1, 0.5, 0.45, 0.75)
  add('square, left third', 1, 0.36, 0.5, 0.85)
  add('square, right third', 1, 0.64, 0.5, 0.85)
  return out
}
