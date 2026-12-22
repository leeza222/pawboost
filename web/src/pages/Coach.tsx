import { useEffect, useRef, useState } from 'react'
import Checkout from '../components/Checkout'
import { drawCard } from '../lib/card'
import { bitmapToTensorData, candidateCrops, fileToBitmap, type Box } from '../ml/image'
import { appealPercentile, loadMeta, scoreImages } from '../ml/models'

type Scored = { name: string; url: string; bitmap: ImageBitmap; appeal: number; pct: number }
type Crop = { label: string; box: Box; appeal: number }

const MAX_FILES = 10
const MAX_MB = 15

export default function Coach() {
  const [photos, setPhotos] = useState<Scored[]>([])
  const [crops, setCrops] = useState<Crop[]>([])
  const [cropIdx, setCropIdx] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [petName, setPetName] = useState('')
  const [tagline, setTagline] = useState('Looking for a loving home 🧡')
  const [shelter, setShelter] = useState('')
  const [paid, setPaid] = useState(false)
  const [checkout, setCheckout] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)

  const best = photos[0]

  async function onFiles(files: FileList | null) {
    setErr('')
    if (!files?.length) return
    const list = Array.from(files).slice(0, MAX_FILES)
    const skipped: string[] = []
    setBusy(true)
    try {
      const meta = await loadMeta()
      const ok: { file: File; bmp: ImageBitmap }[] = []
      for (const f of list) {
        if (!f.type.startsWith('image/') || f.size > MAX_MB * 1e6) {
          skipped.push(`${f.name} (not an image or over ${MAX_MB} MB)`)
          continue
        }
        try {
          ok.push({ file: f, bmp: await fileToBitmap(f) })
        } catch {
          skipped.push(`${f.name} (could not be decoded)`)
        }
      }
      if (!ok.length) throw new Error('No usable photos. ' + skipped.join('; '))
      const res = await scoreImages(ok.map((o) => bitmapToTensorData(o.bmp)))
      const scored = ok
        .map((o, i) => ({
          name: o.file.name, url: URL.createObjectURL(o.file), bitmap: o.bmp,
          appeal: res[i].appeal, pct: appealPercentile(res[i].appeal, meta.appeal_quantiles),
        }))
        .sort((a, b) => b.appeal - a.appeal)
      photos.forEach((p) => URL.revokeObjectURL(p.url))
      setPhotos(scored)

      // crop suggestions for the best photo
      const top = scored[0].bitmap
      const cands = candidateCrops(top.width, top.height)
      const cres = await scoreImages(cands.map((c) => bitmapToTensorData(top, c.box)))
      const cs = cands.map((c, i) => ({ ...c, appeal: cres[i].appeal })).sort((a, b) => b.appeal - a.appeal)
      setCrops(cs)
      setCropIdx(0)
      setPaid(false)
      if (skipped.length) setErr('Skipped: ' + skipped.join('; '))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (best && crops[cropIdx] && canvas.current) {
      drawCard(canvas.current, { bitmap: best.bitmap, box: crops[cropIdx].box, petName, tagline, shelter, watermark: !paid, scale: 1 })
    }
  }, [best, crops, cropIdx, petName, tagline, shelter, paid])

  function download() {
    if (!best || !crops[cropIdx]) return
    const c = document.createElement('canvas')
    drawCard(c, { bitmap: best.bitmap, box: crops[cropIdx].box, petName, tagline, shelter, watermark: !paid, scale: paid ? 2 : 1 })
    c.toBlob((b) => {
      if (!b) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(b)
      a.download = `${(petName || 'pet').replace(/\W+/g, '_')}_pawboost${paid ? '_hd' : ''}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    }, 'image/png')
  }

  return (
    <>
      <h1>Photo Coach</h1>
      <p className="lede">
        Upload up to {MAX_FILES} photos of one pet. A model trained on 9,912 PetFinder photos (Pawpularity) estimates
        each photo's appeal, picks the strongest one and suggests a crop. Everything runs on your device, and your
        photos are never uploaded.
      </p>
      <div className="card row">
        <input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => onFiles(e.target.files)} />
        {busy && <span className="muted">Scoring photos…</span>}
      </div>
      {err && <p className="error">{err}</p>}

      {photos.length > 0 && (
        <>
          <h2>Ranked photos</h2>
          <div className="grid">
            {photos.map((p, i) => (
              <div key={p.url} className={`photo ${i === 0 ? 'best' : ''}`}>
                <img src={p.url} alt={p.name} />
                <span className="badge">{i === 0 ? '★ best · ' : ''}appeal {p.appeal.toFixed(1)} · top {100 - p.pct}%</span>
              </div>
            ))}
          </div>
          <p className="muted small">
            Appeal is an estimate. Pawpularity labels are noisy, so treat small differences (under about 3 points) as a tie.
          </p>

          <h2>Your card</h2>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <canvas ref={canvas} className="cardcanvas" />
            <div style={{ display: 'grid', gap: 12, minWidth: 260, flex: 1 }}>
              <label>Crop suggestion
                <select value={cropIdx} onChange={(e) => setCropIdx(Number(e.target.value))}>
                  {crops.map((c, i) => (
                    <option key={c.label} value={i}>{c.label}: appeal {c.appeal.toFixed(1)}{i === 0 ? ' (best)' : ''}</option>
                  ))}
                </select>
              </label>
              <label>Pet name<input value={petName} maxLength={40} onChange={(e) => setPetName(e.target.value)} /></label>
              <label>Tagline<input value={tagline} maxLength={60} onChange={(e) => setTagline(e.target.value)} /></label>
              <label>Shelter / rescuer<input value={shelter} maxLength={40} onChange={(e) => setShelter(e.target.value)} /></label>
              <div className="row">
                <button onClick={download}>{paid ? 'Download HD card' : 'Download free preview'}</button>
                {!paid && <button className="primary" onClick={() => setCheckout(true)}>Unlock HD and remove watermark</button>}
              </div>
              {paid && <p className="ok small">Thank you! Your payment goes to {shelter || 'the shelter'} (simulated).</p>}
            </div>
          </div>
        </>
      )}

      {checkout && (
        <Checkout title="Pay what you want for the HD card" kind="photo-unlock" petName={petName || 'pet'}
          presets={[1, 3, 5]} onClose={() => setCheckout(false)}
          onPaid={() => { setPaid(true); setCheckout(false) }} />
      )}
    </>
  )
}
