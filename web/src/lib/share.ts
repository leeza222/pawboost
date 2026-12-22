// Sponsor pages need no backend: the pet profile is encoded in the share link itself.
import type { PetInput } from '../ml/features'

export type SharedPet = PetInput & { ShelterName?: string }

const toB64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
const fromB64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)))

export function encodePet(p: SharedPet): string {
  return encodeURIComponent(toB64(JSON.stringify(p)))
}

export function decodePet(s: string | null): SharedPet | null {
  if (!s) return null
  try {
    const p = JSON.parse(fromB64(decodeURIComponent(s)))
    return typeof p === 'object' && p && 'Type' in p ? (p as SharedPet) : null
  } catch {
    return null
  }
}

export function shareUrl(p: SharedPet): string {
  const base = window.location.href.split('#')[0]
  return `${base}#/sponsor?p=${encodePet(p)}`
}
