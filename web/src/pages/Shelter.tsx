import { useState } from 'react'
import { Link } from 'react-router-dom'
import { parseCsv } from '../lib/csv'
import { listPayments, totalRaised } from '../lib/payments'
import { encodePet, type SharedPet } from '../lib/share'
import { RAW_NUMERIC } from '../ml/features'
import { loadMeta, predictAdoption, type AdoptionResult } from '../ml/models'

type Row = { pet: SharedPet; res: AdoptionResult; careMyr: number }
const MAX_ROWS = 2000

function toPet(r: Record<string, string>): SharedPet | null {
  const p: Record<string, unknown> = { Name: r.Name ?? '', Description: r.Description ?? '' }
  for (const c of RAW_NUMERIC) {
    const v = Number(r[c])
    if (r[c] === undefined || r[c] === '' || !Number.isFinite(v)) return null
    p[c] = v
  }
  return p as SharedPet
}

export default function Shelter() {
  const [rows, setRows] = useState<Row[]>([])
  const [skipped, setSkipped] = useState(0)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function load(text: string) {
    setErr('')
    setBusy(true)
    try {
      const recs = parseCsv(text).slice(0, MAX_ROWS)
      const pets = recs.map(toPet)
      const good = pets.filter((p): p is SharedPet => p !== null)
      setSkipped(pets.length - good.length)
      if (!good.length) throw new Error(`No valid rows. Required columns: ${RAW_NUMERIC.join(', ')}, Name, Description`)
      const [meta, res] = await Promise.all([loadMeta(), predictAdoption(good.map((pet) => ({ pet, pca: null })))])
      const out = good.map((pet, i) => {
        const perDay = pet.Type === 1 ? meta.cost_per_day_myr.dog : meta.cost_per_day_myr.cat
        return { pet, res: res[i], careMyr: res[i].days * perDay * Math.max(1, pet.Quantity) }
      })
      setRows(out.sort((a, b) => b.res.days - a.res.days))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const totalCare = rows.reduce((s, r) => s + r.careMyr, 0)
  const payments = listPayments()

  return (
    <>
      <h1>Shelter view</h1>
      <p className="lede">
        Upload your listings as a CSV (PetFinder column format). PawBoost ranks the pets by how long they are likely to
        wait, so sponsorship campaigns go to the animals that need them most. Nothing leaves your browser.
      </p>
      <div className="card row">
        <input type="file" accept=".csv,text/csv" disabled={busy} onChange={async (e) => { const f = e.target.files?.[0]; if (f) load(await f.text()) }} />
        <button disabled={busy} onClick={async () => load(await (await fetch(import.meta.env.BASE_URL + 'demo/sample_pets.csv')).text())}>
          Load demo listings (synthetic)
        </button>
        {busy && <span className="muted">Scoring…</span>}
      </div>
      {err && <p className="error">{err}</p>}
      {skipped > 0 && <p className="muted small">{skipped} rows skipped (missing or non-numeric required fields).</p>}

      <div className="grid" style={{ marginTop: 16 }}>
        <div className="card"><div className="muted small">Pets scored</div><div className="stat">{rows.length}</div></div>
        <div className="card"><div className="muted small">Predicted long-stayers (class 4)</div><div className="stat">{rows.filter((r) => r.res.cls === 4).length}</div></div>
        <div className="card"><div className="muted small">Total cost of care to fund</div><div className="stat">RM {Math.round(totalCare).toLocaleString()}</div></div>
        <div className="card"><div className="muted small">Raised in this browser (simulated)</div><div className="stat">${totalRaised().toFixed(0)}</div><div className="small muted">{payments.length} payments</div></div>
      </div>

      {rows.length > 0 && (
        <>
          <h2>Sponsorship priority</h2>
          <table>
            <thead><tr><th>Pet</th><th>Type / age</th><th>Expected wait</th><th>Care cost</th><th></th></tr></thead>
            <tbody>
              {rows.slice(0, 100).map((r, i) => (
                <tr key={i}>
                  <td>{r.pet.Name || <span className="muted">(no name)</span>}</td>
                  <td>{r.pet.Type === 1 ? 'Dog' : 'Cat'} · {r.pet.Age} mo</td>
                  <td>~{Math.round(r.res.days)} days</td>
                  <td>RM {Math.round(r.careMyr)}</td>
                  <td><Link to={`/sponsor?p=${encodePet(r.pet)}`}>Sponsor page →</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}
