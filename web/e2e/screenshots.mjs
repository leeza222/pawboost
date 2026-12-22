// Media-gallery screenshots of the site. Usage:
//   node e2e/screenshots.mjs <baseUrl> <outDir> <img1> [img2 ...]
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const [base, out, ...imgs] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: true })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: 'light' })
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin })
const page = await ctx.newPage()
const shot = async (name, full = false) => {
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full })
  console.log('saved', name)
}

await page.goto(base)
await shot('01_home')

// Photo Coach
await page.goto(base + '#/coach')
await page.setInputFiles('input[type=file]', imgs)
await page.waitForSelector('.photo.best', { timeout: 90_000 })
await page.fill('input[maxlength="40"] >> nth=0', 'Luna')
await page.fill('input[maxlength="40"] >> nth=1', 'Happy Paws Rescue')
await page.evaluate(() => window.scrollTo(0, 0))
await shot('02_coach_ranked')
await page.locator('h2', { hasText: 'Your card' }).scrollIntoViewIfNeeded()
await shot('03_coach_card')
await page.click('text=Unlock HD and remove watermark')
await shot('04_coach_checkout')
await page.click('text=/Pay \\$\\d+ \\(simulated\\)/')

// Sponsor a Pet: an older cat, few photos, short description (a likely long-stayer)
await page.goto(base + '#/sponsor')
await page.waitForSelector('select option[value="307"]', { state: 'attached' })
const num = (i, v) => page.fill(`input[type=number] >> nth=${i}`, String(v))
await page.fill('label:has-text("Name") input', 'Luna')
await num(0, 30) // age (months)
await num(1, 1) // quantity
await num(2, 50) // fee
await num(3, 1) // photos
await page.fill('label:has-text("Shelter") input', 'Happy Paws Rescue')
await page.fill('textarea', 'Luna is a calm adult cat. Rescued from a construction site.')
await page.click('text=Predict and build ask')
await page.waitForSelector('text=/~\\d+ days/', { timeout: 30_000 })
await page.locator('.stat').first().scrollIntoViewIfNeeded()
await shot('05_sponsor_prediction', true)

// Shared sponsor page (what a donor sees)
await page.click('text=Copy sponsor link').catch(() => {})
const url = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null)
if (url) {
  await page.goto(url)
  await page.waitForSelector('text=/~\\d+ days/', { timeout: 30_000 })
  await shot('06_sponsor_donor_view')
}

// Shelter view
await page.goto(base + '#/shelter')
await page.click('text=Load demo listings (synthetic)')
await page.waitForSelector('tbody tr', { timeout: 30_000 })
await shot('07_shelter_priority')

await browser.close()
