import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FEATURES, buildFeatures, type PetInput } from './features'

const fixture = JSON.parse(
  readFileSync(new URL('../../../tests/fixtures/features_fixture.json', import.meta.url), 'utf8'),
) as { features: string[]; cases: { input: PetInput; expected: (number | null)[] }[] }

describe('features.ts matches ml/features.py', () => {
  it('has the same feature order', () => {
    expect(FEATURES).toEqual(fixture.features)
  })
  it.each(fixture.cases.map((c, i) => [i, c] as const))('case %i', (_, c) => {
    const got = buildFeatures(c.input, null)
    c.expected.forEach((e, j) => {
      if (e === null) expect(Number.isNaN(got[j]), FEATURES[j]).toBe(true)
      else expect(got[j], FEATURES[j]).toBeCloseTo(e, 4)
    })
  })
})
