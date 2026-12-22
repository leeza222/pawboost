// Line-by-line port of ml/features.py. Keep in sync: tests/fixtures/features_fixture.json checks parity.

export const RAW_NUMERIC = [
  'Type', 'Age', 'Breed1', 'Breed2', 'Gender', 'Color1', 'Color2', 'Color3',
  'MaturitySize', 'FurLength', 'Vaccinated', 'Dewormed', 'Sterilized', 'Health',
  'Quantity', 'Fee', 'State', 'PhotoAmt', 'VideoAmt',
] as const

export const KEYWORDS = [
  'free', 'urgent', 'vaccinat', 'neuter', 'spay', 'toilet', 'trained', 'playful',
  'friendly', 'cute', 'active', 'healthy', 'rescue', 'abandon', 'adopt', 'kitten', 'puppy',
]

export const PCA_DIM = 32
const MIXED_BREED_ID = 307

const PCA_COLS = Array.from({ length: PCA_DIM }, (_, i) => `img_pca_${i}`)
const TEXT_COLS = [
  'desc_len', 'desc_words', 'desc_upper_ratio', 'desc_non_ascii_ratio', 'desc_exclaim',
  'has_name', 'name_len', ...KEYWORDS.map((k) => `kw_${k}`),
]
const DERIVED_COLS = ['is_mixed', 'pure_breed', 'two_breeds', 'n_colors', 'fee_per_pet', 'age_years_lt1']

export const FEATURES: string[] = [...RAW_NUMERIC, ...DERIVED_COLS, ...TEXT_COLS, ...PCA_COLS]

export type PetInput = Record<(typeof RAW_NUMERIC)[number], number> & {
  Name: string
  Description: string
}

const NO_NAME = /no ?name|unknown|not named/i

// Python str.isupper() on a single char: cased and upper-case
const isUpper = (c: string) => c !== c.toLowerCase() && c === c.toUpperCase()

function textFeats(name: string, desc: string): Record<string, number> {
  const chars = Array.from(desc ?? '') // code points, like Python len()
  const n = chars.length
  const low = (desc ?? '').toLowerCase()
  const nm = (name ?? '').trim()
  const f: Record<string, number> = {
    desc_len: n,
    desc_words: (desc ?? '').split(/\s+/u).filter(Boolean).length,
    desc_upper_ratio: n ? chars.filter(isUpper).length / n : 0,
    desc_non_ascii_ratio: n ? chars.filter((c) => c.codePointAt(0)! > 127).length / n : 0,
    desc_exclaim: chars.filter((c) => c === '!').length,
    has_name: nm && !NO_NAME.test(nm) ? 1 : 0,
    name_len: Array.from(nm).length,
  }
  for (const k of KEYWORDS) f[`kw_${k}`] = low.includes(k) ? 1 : 0
  return f
}

/** Pet + optional image PCA vector -> Float32Array in FEATURES order (NaN = missing). */
export function buildFeatures(rec: PetInput, imgPca: Float32Array | null): Float32Array {
  const f: Record<string, number> = {}
  for (const c of RAW_NUMERIC) f[c] = Number(rec[c])
  const b1 = Number(rec.Breed1)
  const b2 = Number(rec.Breed2)
  f.is_mixed = b1 === MIXED_BREED_ID || b2 === MIXED_BREED_ID ? 1 : 0
  f.pure_breed = b1 !== MIXED_BREED_ID && (b2 === 0 || b2 === b1) ? 1 : 0
  f.two_breeds = b2 !== 0 && b2 !== b1 ? 1 : 0
  f.n_colors = [rec.Color1, rec.Color2, rec.Color3].filter((c) => Number(c) > 0).length
  f.fee_per_pet = Number(rec.Fee) / Math.max(1, Number(rec.Quantity))
  f.age_years_lt1 = Number(rec.Age) < 12 ? 1 : 0
  Object.assign(f, textFeats(rec.Name, rec.Description))
  PCA_COLS.forEach((c, i) => {
    f[c] = imgPca && Number.isFinite(imgPca[i]) ? imgPca[i] : NaN
  })
  return Float32Array.from(FEATURES, (c) => f[c])
}
