import { useState } from 'react'
import { recordPayment, type Payment } from '../lib/payments'

type Props = {
  title: string
  kind: Payment['kind']
  petName: string
  presets: number[]
  onClose: () => void
  onPaid: (p: Payment) => void
}

/** SIMULATED checkout: stands in for a Stripe Payment Link in test mode. */
export default function Checkout({ title, kind, petName, presets, onClose, onPaid }: Props) {
  const [amount, setAmount] = useState(presets[1] ?? presets[0])
  const [err, setErr] = useState('')
  const pay = () => {
    try {
      onPaid(recordPayment({ kind, amountUsd: amount, petName }))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <div className="modal-bg" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>{title}</h2>
        <p className="muted small">Test mode. No real payment is taken. In production, this goes to the shelter's own payment account.</p>
        <div className="row">
          {presets.map((p) => (
            <button key={p} className={p === amount ? 'primary' : ''} onClick={() => setAmount(p)}>
              ${p}
            </button>
          ))}
          <label style={{ flexDirection: 'row', alignItems: 'center' }}>
            $
            <input type="number" min={1} max={500} value={amount} style={{ width: 80 }}
              onChange={(e) => setAmount(Number(e.target.value))} />
          </label>
        </div>
        {err && <p className="error small">{err}</p>}
        <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={pay}>Pay ${amount} (simulated)</button>
        </div>
      </div>
    </div>
  )
}
