// SIMULATED payments. No money moves. In production this would be a Stripe Payment Link /
// Checkout session whose connected account is the shelter's own (funds go straight to them).
// The ledger lives in localStorage so the demo can show running totals.

export type Payment = {
  id: string
  kind: 'photo-unlock' | 'sponsor'
  amountUsd: number
  petName: string
  at: string
}

const KEY = 'pawboost.simulated.payments'
const MAX_PER_HOUR = 20 // demo abuse guard; real deployment uses Turnstile + server-side rate limits

export function listPayments(): Payment[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Payment[]
  } catch {
    return []
  }
}

export function recordPayment(p: Omit<Payment, 'id' | 'at'>): Payment {
  const all = listPayments()
  const hourAgo = Date.now() - 3600_000
  if (all.filter((x) => Date.parse(x.at) > hourAgo).length >= MAX_PER_HOUR) {
    throw new Error('Too many payments in the last hour (rate limit). Please try again later.')
  }
  if (!(p.amountUsd >= 1 && p.amountUsd <= 500)) throw new Error('Amount must be between $1 and $500.')
  const rec: Payment = { ...p, id: crypto.randomUUID(), at: new Date().toISOString() }
  localStorage.setItem(KEY, JSON.stringify([...all, rec]))
  return rec
}

export const totalRaised = () => listPayments().reduce((s, p) => s + p.amountUsd, 0)
