// Eight small pictures on one, with their names: what is looked at first, so that only a picture with
// something odd on it is opened large.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const ON_ONE = 8

export async function sheets(folder, names) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const made = []
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
    for (let at = 0; at < names.length; at += ON_ONE) {
      const cells = names.slice(at, at + ON_ONE).map((name) => `<figure><img src="data:image/png;base64,${readFileSync(join(folder, name)).toString('base64')}"><figcaption>${name}</figcaption></figure>`)
      await page.setContent(`<style>body{margin:8px;background:#777;font:12px system-ui;display:grid;grid-template-columns:repeat(4,1fr);gap:8px}figure{margin:0}img{width:100%;display:block}figcaption{color:#fff;overflow:hidden;white-space:nowrap}</style>${cells.join('')}`)
      const name = `sheet-${made.length + 1}.png`
      await page.screenshot({ path: join(folder, name), fullPage: true })
      made.push(name)
    }
  } finally {
    await browser.close()
  }
  return made
}
