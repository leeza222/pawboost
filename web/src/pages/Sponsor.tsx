import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Checkout from '../components/Checkout'
import type { PetInput } from '../ml/features'
import { bitmapToTensorData, fileToBitmap } from '../ml/image'
import { loadMeta, predictAdoption, scoreImages, type AdoptionResult, type ModelMeta } from '../ml/models'
import { decodePet, shareUrl, type SharedPet } from '../lib/share'

const SPEED_TEXT = [
  'likely adopted the same day',
  'likely adopted within a week',
  'likely adopted within a month',
  'likely waits 1–3 months',
  'at risk of waiting 100+ days',
]
const MYR_PER_USD = 4.4 // assumption; shown in the UI

export const DEFAULT_PET: SharedPet = {
  Type: 2, Name: '', Age: 3, Breed1: 266, Breed2: 0, Gender: 2, Color1: 1, Color2: 0, Color3: 0,
  MaturitySize: 2, FurLength: 1, Vaccinated: 2, Dewormed: 2, Sterilized: 2, Health: 1, Quantity: 1,
  Fee: 0, State: 41326, PhotoAmt: 1, VideoAmt: 0, Description: '', ShelterName: '',
}

type Tip = { text: string; deltaDays: number }

function scenarios(p: PetInput): { text: string; pet: PetInput }[] {
  const out: { text: string; pet: PetInput }[] = []
  if (p.PhotoAmt < 5) out.push({ text: `Add ${5 - p.PhotoAmt} more photos (5 in total)`, pet: { ...p, PhotoAmt: 5 } })
  if (p.Fee > 0) out.push({ text: 'Waive the adoption fee', pet: { ...p, Fee: 0 } })
  if (Array.from(p.Description).length < 300)
    out.push({
      text: 'Write a longer description (300+ characters about personality, health and habits)',
      pet: { ...p, Description: p.Description + ' is a lovely pet and'.repeat(Math.ceil((320 - Array.from(p.Description).length) / 21)) },
    })
  if (!p.Name.trim()) out.push({ text: 'Give the pet a name', pet: { ...p, Name: 'Buddy' } })
  if (p.Sterilized !== 1) out.push({ text: 'Sterilise (a great use of sponsorship money)', pet: { ...p, Sterilized: 1 } })
  if (p.Vaccinated !== 1) out.push({ text: 'Vaccinate', pet: { ...p, Vaccinated: 1 } })
  return out
}

export default function Sponsor() {
  const [params] = useSearchParams()
  const shared = useMemo(() => decodePet(params.get('p')), [params])
  const [pet, setPet] = useState<SharedPet>(shared ?? DEFAULT_PET)
  const [pca, setPca] = useState<Float32Array | null>(null)
  const [photoUrl, setPhotoUrl] = useState('')
  const [meta, setMeta] = useState<ModelMeta | null>(null)
  const [res, setRes] = useState<AdoptionResult | null>(null)
  const [tips, setTips] = useState<Tip[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [checkout, setCheckout] = useState(false)
  const [thanks, setThanks] = useState('')
  const [copied, setCopied] = useState(false)
  const sponsorView = !!shared

  useEffect(() => {
    loadMeta().then(setMeta, (e) => setErr(String(e)))
  }, [])
  useEffect(() => {
    if (shared) void predict(shared)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared])

  const set = (k: keyof SharedPet) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setPet((p) => ({ ...p, [k]: e.target.type === 'number' || e.target.tagName === 'SELECT' ? Number(e.target.value) : e.target.value }))

  async function onPhoto(f: File | undefined) {
    if (!f) return
    try {
      const bmp = await fileToBitmap(f)
      const [r] = await scoreImages([bitmapToTensorData(bmp)])
      setPca(r.pca)
      setPhotoUrl(URL.createObjectURL(f))
      setPet((p) => ({ ...p, PhotoAmt: Math.max(1, p.PhotoAmt) }))
    } catch {
      setErr('Could not read that photo. Try a JPG or PNG.')
    }
  }

  async function predict(p: SharedPet = pet) {
    setErr('')
    if (p.Age < 0 || p.Age > 255 || p.Quantity < 1 || p.Fee < 0) {
      setErr('Check age (0–255 months), quantity (1 or more) and fee (0 or more).')
      return
    }
    setBusy(true)
    try {
      const sc = scenarios(p)
      const all = await predictAdoption([{ pet: p, pca }, ...sc.map((s) => ({ pet: s.pet, pca }))])
      setRes(all[0])
      setTips(
        sc.map((s, i) => ({ text: s.text, deltaDays: all[i + 1].days - all[0].days }))
          .filter((t) => t.deltaDays < -1)
          .sort((a, b) => a.deltaDays - b.deltaDays),
      )
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const perDay = meta ? (pet.Type === 1 ? meta.cost_per_day_myr.dog : meta.cost_per_day_myr.cat) : 0
  const careMyr = res ? res.days * perDay * Math.max(1, pet.Quantity) : 0
  const breeds = meta?.labels?.breeds.filter((b) => b.Type === pet.Type) ?? []
  const name = pet.Name || 'this pet'

  return (
    <>
      <h1>{sponsorView ? `Sponsor ${name}'s stay` : 'Sponsor a Pet'}</h1>
      <p className="lede">
        {sponsorView
          ? `${pet.ShelterName || 'A rescuer'} is caring for ${name}. Your sponsorship covers food and vet care until adoption.`
          : 'Shelters enter a pet profile. A model trained on about 15,000 past PetFinder listings estimates how long the pet will wait, turns that into a cost-of-care ask, suggests profile changes that should shorten the wait, and creates a sponsor link to share.'}
      </p>

      {!sponsorView && (
        <div className="card form">
          <label>Species<select value={pet.Type} onChange={set('Type')}><option value={1}>Dog</option><option value={2}>Cat</option></select></label>
          <label>Name<input value={pet.Name} maxLength={60} onChange={set('Name')} /></label>
          <label>Age (months)<input type="number" min={0} max={255} value={pet.Age} onChange={set('Age')} /></label>
          <label>Gender<select value={pet.Gender} onChange={set('Gender')}><option value={1}>Male</option><option value={2}>Female</option><option value={3}>Group (mixed)</option></select></label>
          <label>Primary breed<select value={pet.Breed1} onChange={set('Breed1')}>
            {breeds.map((b) => <option key={b.BreedID} value={b.BreedID}>{b.BreedName}</option>)}
            <option value={307}>Mixed Breed</option></select></label>
          <label>Color<select value={pet.Color1} onChange={set('Color1')}>
            {meta?.labels?.colors.map((c) => <option key={c.ColorID} value={c.ColorID}>{c.ColorName}</option>)}</select></label>
          <label>Size at maturity<select value={pet.MaturitySize} onChange={set('MaturitySize')}><option value={1}>Small</option><option value={2}>Medium</option><option value={3}>Large</option><option value={4}>Extra large</option></select></label>
          <label>Fur length<select value={pet.FurLength} onChange={set('FurLength')}><option value={1}>Short</option><option value={2}>Medium</option><option value={3}>Long</option></select></label>
          <label>Vaccinated<select value={pet.Vaccinated} onChange={set('Vaccinated')}><option value={1}>Yes</option><option value={2}>No</option><option value={3}>Not sure</option></select></label>
          <label>Dewormed<select value={pet.Dewormed} onChange={set('Dewormed')}><option value={1}>Yes</option><option value={2}>No</option><option value={3}>Not sure</option></select></label>
          <label>Sterilised<select value={pet.Sterilized} onChange={set('Sterilized')}><option value={1}>Yes</option><option value={2}>No</option><option value={3}>Not sure</option></select></label>
          <label>Health<select value={pet.Health} onChange={set('Health')}><option value={1}>Healthy</option><option value={2}>Minor injury</option><option value={3}>Serious injury</option></select></label>
          <label>Number of pets in listing<input type="number" min={1} max={20} value={pet.Quantity} onChange={set('Quantity')} /></label>
          <label>Adoption fee (RM)<input type="number" min={0} max={3000} value={pet.Fee} onChange={set('Fee')} /></label>
          <label>State<select value={pet.State} onChange={set('State')}>
            {meta?.labels?.states.map((s) => <option key={s.StateID} value={s.StateID}>{s.StateName}</option>)}</select></label>
          <label>Photos in listing<input type="number" min={0} max={30} value={pet.PhotoAmt} onChange={set('PhotoAmt')} /></label>
          <label>Shelter / rescuer name<input value={pet.ShelterName} maxLength={60} onChange={set('ShelterName')} /></label>
          <label>Main photo (optional, stays on your device)<input type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files?.[0])} /></label>
          <label className="wide">Description<textarea value={pet.Description} maxLength={6000} onChange={set('Description')} /></label>
          <div className="wide row">
            <button className="primary" disabled={busy || !meta} onClick={() => predict()}>{busy ? 'Predicting…' : 'Predict and build ask'}</button>
            {photoUrl && <img src={photoUrl} alt="" style={{ height: 48, borderRadius: 8 }} />}
          </div>
        </div>
      )}
      {err && <p className="error">{err}</p>}

      {res && (
        <div className="grid" style={{ marginTop: 16 }}>
          <div className="card">
            <div className="muted small">Model estimate</div>
            <div className="stat">~{Math.round(res.days)} days</div>
            <div>{name} is {SPEED_TEXT[res.cls]}</div>
            <div className="bar" style={{ marginTop: 8 }}><span style={{ width: `${(res.score / 4) * 100}%` }} /></div>
          </div>
          <div className="card">
            <div className="muted small">Estimated cost of care until adoption</div>
            <div className="stat">RM {Math.round(careMyr)}</div>
            <div className="small muted">≈ ${Math.round(careMyr / MYR_PER_USD)} · RM {perDay}/day assumption × {Math.max(1, pet.Quantity)} pet(s)</div>
          </div>
          <div className="card">
            <div className="muted small">Sponsor</div>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="primary" onClick={() => setCheckout(true)}>Sponsor {name}</button>
            </div>
            {thanks && <p className="ok small">{thanks}</p>}
            {!sponsorView && (
              <button style={{ marginTop: 8 }} onClick={() => navigator.clipboard.writeText(shareUrl(pet)).then(() => setCopied(true))}>
                {copied ? 'Link copied ✓' : 'Copy sponsor link'}
              </button>
            )}
          </div>
        </div>
      )}

      {res && !sponsorView && (
        <>
          <h2>Profile tips the model expects to shorten the wait</h2>
          {tips.length ? (
            <table>
              <thead><tr><th>Change</th><th>Predicted effect</th></tr></thead>
              <tbody>{tips.map((t) => <tr key={t.text}><td>{t.text}</td><td>{Math.round(t.deltaDays)} days</td></tr>)}</tbody>
            </table>
          ) : <p className="muted">This profile already scores well on every change we test.</p>}
          <p className="muted small">These are associations learned from past listings, not guaranteed causal effects.</p>
        </>
      )}

      {checkout && res && (
        <Checkout title={`Sponsor ${name}`} kind="sponsor" petName={name}
          presets={[5, Math.max(6, Math.round((perDay * 30) / MYR_PER_USD)), Math.max(10, Math.round(careMyr / MYR_PER_USD))]}
          onClose={() => setCheckout(false)}
          onPaid={(p) => { setCheckout(false); setThanks(`Thank you! $${p.amountUsd} sponsorship recorded (simulated).`) }} />
      )}
    </>
  )
}
