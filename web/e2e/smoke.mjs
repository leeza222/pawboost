// End-to-end smoke test against the built site (npm run build && npm run preview).
// Usage: node e2e/smoke.mjs <baseUrl> <img1> <img2> [...]
// Env CHROME=/path/to/chrome (default /usr/bin/google-chrome).
import { chromium } from 'playwright-core'

const [base = 'http://localhost:4173/', ...imgs] = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: true })
const page = await browser.newPage()
const errors = []
const external = new Set()
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))
page.on('request', (r) => {
  const u = new URL(r.url())
  if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) external.add(u.host)
})

let failed = false
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) failed = true
}

// 1) Photo Coach
await page.goto(base + '#/coach')
await page.setInputFiles('input[type=file]', imgs)
await page.waitForSelector('.photo.best', { timeout: 60_000 })
const badges = await page.$$eval('.photo .badge', (els) => els.map((e) => e.textContent))
check(badges.length === imgs.length, `coach ranked ${badges.length}/${imgs.length} photos: ${badges.join(' | ')}`)
const crops = await page.$$eval('select option', (els) => els.map((e) => e.textContent))
check(crops.length >= 2, `coach crop suggestions: ${crops.length}`)
await page.fill('input[maxlength="40"]', 'Mochi')
await page.click('text=Unlock HD and remove watermark')
await page.click('text=/Pay \\$\\d+ \\(simulated\\)/')
check(await page.isVisible('text=Download HD card'), 'simulated unlock -> HD download available')

// 2) Sponsor a Pet
await page.goto(base + '#/sponsor')
await page.waitForSelector('select option[value="307"]', { state: 'attached' })
await page.fill('textarea', 'Mochi is a calm, affectionate cat who loves naps.')
await page.click('text=Predict and build ask')
await page.waitForSelector('text=/~\\d+ days/', { timeout: 30_000 })
const days = await page.textContent('.stat')
const tips = await page.$$eval('tbody tr', (els) => els.map((e) => e.textContent))
check(/~\d+ days/.test(days ?? ''), `sponsor prediction: ${days}; tips: ${tips.length}`)

// edge case: invalid input must not crash
await page.fill('input[type=number] >> nth=0', '-5')
await page.click('text=Predict and build ask')
check(await page.isVisible('.error'), 'invalid age shows validation error')

// 3) Shelter view with demo CSV, then open a shared sponsor page
await page.goto(base + '#/shelter')
await page.click('text=Load demo listings (synthetic)')
await page.waitForSelector('tbody tr', { timeout: 30_000 })
const n = await page.$$eval('tbody tr', (els) => els.length)
check(n > 10, `shelter scored ${n} demo pets`)
await page.click('tbody tr >> nth=0 >> text=Sponsor page →')
await page.waitForSelector('text=/Sponsor .*stay/', { timeout: 30_000 })
check(await page.isVisible('text=/~\\d+ days/'), 'shared sponsor page renders a prediction')

check(errors.length === 0, `console errors: ${errors.length}${errors.length ? '\n  ' + errors.join('\n  ') : ''}`)
check(external.size === 0, `external hosts contacted: ${[...external].join(', ') || 'none'}`)
await browser.close()
process.exit(failed ? 1 : 0)
