// In-browser inference with onnxruntime-web (WASM). Models are static files in /public/models,
// cached by the CDN/browser: inference cost to the shelter is zero.
import * as ort from 'onnxruntime-web/wasm'
import { FEATURES, buildFeatures, type PetInput } from './features'
import { IMG_SIZE } from './image'

ort.env.wasm.numThreads = 1 // no cross-origin isolation needed on static hosts

export type ModelMeta = {
  thresholds: number[]
  class_days: number[]
  appeal_quantiles: number[] // OOF quantiles 0..100 for "better than X% of photos"
  cost_per_day_myr: { dog: number; cat: number }
  features: string[]
  labels?: {
    breeds: { BreedID: number; Type: number; BreedName: string }[]
    colors: { ColorID: number; ColorName: string }[]
    states: { StateID: number; StateName: string }[]
  }
}

const BASE = import.meta.env.BASE_URL + 'models/'
let imageSess: Promise<ort.InferenceSession> | null = null
let adoptSess: Promise<ort.InferenceSession> | null = null
let metaP: Promise<ModelMeta> | null = null

export const loadMeta = (): Promise<ModelMeta> =>
  (metaP ??= fetch(BASE + 'model_meta.json').then((r) => {
    if (!r.ok) throw new Error('model_meta.json missing: run `python -I -m ml.export_onnx`')
    return r.json()
  }))

const opts: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'] }
const getImage = () => (imageSess ??= ort.InferenceSession.create(BASE + 'image.onnx', opts))
const getAdopt = () => (adoptSess ??= ort.InferenceSession.create(BASE + 'adoption.onnx', opts))

export type ImageResult = { appeal: number; pca: Float32Array }

/** One or more preprocessed images (from bitmapToTensorData) -> appeal score + PCA embedding each. */
export async function scoreImages(tensors: Float32Array[]): Promise<ImageResult[]> {
  const sess = await getImage()
  const n = tensors.length
  const plane = 3 * IMG_SIZE * IMG_SIZE
  const buf = new Float32Array(n * plane)
  tensors.forEach((t, i) => buf.set(t, i * plane))
  const out = await sess.run({ image: new ort.Tensor('float32', buf, [n, 3, IMG_SIZE, IMG_SIZE]) })
  const appeal = out.appeal.data as Float32Array
  const pca = out.emb_pca.data as Float32Array
  const d = pca.length / n
  return Array.from({ length: n }, (_, i) => ({ appeal: appeal[i], pca: pca.slice(i * d, (i + 1) * d) }))
}

export function appealPercentile(score: number, q: number[]): number {
  let i = 0
  while (i < q.length && q[i] <= score) i++
  return Math.max(0, Math.min(100, i - 1))
}

export type AdoptionResult = {
  score: number // regression score on 0..4 AdoptionSpeed scale
  cls: number // thresholded class
  days: number // interpolated expected days in care
}

/** Piecewise-linear interpolation of expected days on the continuous score. */
export function scoreToDays(score: number, classDays: number[]): number {
  const s = Math.max(0, Math.min(classDays.length - 1, score))
  const lo = Math.floor(s)
  const hi = Math.min(classDays.length - 1, lo + 1)
  return classDays[lo] + (classDays[hi] - classDays[lo]) * (s - lo)
}

export async function predictAdoption(pets: { pet: PetInput; pca: Float32Array | null }[]): Promise<AdoptionResult[]> {
  const [sess, meta] = await Promise.all([getAdopt(), loadMeta()])
  const nf = FEATURES.length
  const buf = new Float32Array(pets.length * nf)
  pets.forEach(({ pet, pca }, i) => buf.set(buildFeatures(pet, pca), i * nf))
  const out = await sess.run({ features: new ort.Tensor('float32', buf, [pets.length, nf]) })
  const scores = Object.values(out)[0].data as Float32Array
  return Array.from(scores, (score) => {
    const cls = meta.thresholds.filter((t) => score >= t).length
    return { score, cls, days: scoreToDays(score, meta.class_days) }
  })
}
