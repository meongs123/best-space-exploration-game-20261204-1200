// capture.mjs — capture the 4 shots from the real sim + verify determinism.
//
// Run: node22 probes/capture.mjs [1 2 3 4]   (server on 8123)
// Each shot is captured TWICE as JPEG (1280x720, q85) and the two runs
// must be byte-identical (sha256). Sizes must be <= 256 KiB. Also prints
// the right-side flat-dark fraction of the frame (M3: target < 15% —
// QC2 measured ~40% flat dark sky on the cover's right side).
import { chromium } from 'playwright-core';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const BASE = 'http://localhost:8123/index.html';
const NAMES = { 1: '01-cover.jpg', 2: '02-atlas.jpg', 3: '03-bank.jpg', 4: '04-complete.jpg' };
const wanted = process.argv.slice(2).map(Number).filter((n) => n >= 1 && n <= 4);
const shots = wanted.length ? wanted : [1, 2, 3, 4];

const browser = await chromium.launch({
  executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

async function flatFraction() {
  return page.evaluate(() => {
    const cv = document.getElementById('game');
    const g = cv.getContext('2d');
    const img = g.getImageData(0, 0, 1280, 720).data;
    // Right 40% of the play area, between the HUD strip and the log row.
    let flat = 0;
    let total = 0;
    for (let y = 150; y < 590; y += 2) {
      for (let x = 768; x < 1280; x += 2) {
        const i = (y * 1280 + x) * 4;
        total += 1;
        if (Math.max(img[i], img[i + 1], img[i + 2]) < 30) flat += 1;
      }
    }
    return { rightFlatPct: +(100 * flat / total).toFixed(1) };
  });
}

for (const n of shots) {
  const hashes = [];
  let report = null;
  let flat = null;
  for (let run = 1; run <= 2; run += 1) {
    await page.goto(`${BASE}?shot=${n}&seed=20261204`);
    try {
      await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 60000 });
    } catch {
      report = await page.evaluate(() => window.__shotReport);
      console.log(`SHOT${n} NOT READY run${run}: ${JSON.stringify(report)}`);
      break;
    }
    report = await page.evaluate(() => window.__shotReport);
    const buf = await page.screenshot({ type: 'jpeg', quality: 85 });
    hashes.push(createHash('sha256').update(buf).digest('hex'));
    if (run === 1) {
      flat = await flatFraction();
      writeFileSync(`screenshots/${NAMES[n]}`, buf);
      console.log(`SHOT${n} ${NAMES[n]} ${buf.length} bytes sha ${hashes[0].slice(0, 16)}… report ${JSON.stringify(report)} flat ${JSON.stringify(flat)}`);
    } else {
      console.log(`SHOT${n} run2 sha ${hashes[1].slice(0, 16)}… byte-identical=${hashes[0] === hashes[1]}`);
    }
  }
}
console.log('ERRORS', JSON.stringify(errs));
await browser.close();
