// Is a switch between two places an instant swap? `npm run look -- swap FROM TO`
//   npm run look -- swap "tab/f9?subtab=feed@Reading@Telescope" "" --add-files FILE.json [--phone] [--home-canvas] [--scroll N] [--shots DIR]
// FROM and TO are pages as `npm run look` takes them (route@Label@Label: click each label in turn).
// It opens FROM, then goes to TO by the rail's link (by address at phone size) and looks at every
// frame for 1.5 s: how many layers of the shell's main area are on screen, and whether any web view
// or iframe of a hidden one is. Two layers in one frame is the overlap the Mac app showed
// (2026-12-22: F9's Feed seen through Home for a moment). It also reports the shared scroller's
// position after the switch. Exit code 1 when a frame showed two places.

/* global window, document, performance, requestAnimationFrame, getComputedStyle, PopStateEvent */

async function open(page, base, spec) {
  const [route, ...labels] = spec.split('@')
  await page.goto(`${base}/${route}`)
  await page.waitForTimeout(3000)
  for (const label of labels) {
    await page.getByText(label, { exact: false }).first().click()
    await page.waitForTimeout(1500)
  }
}

export async function checkSwap(opts, { openSession }) {
  const [from = 'tab/f9', to = ''] = opts.pages
  const { page, base, close, reportErrors } = await openSession({ ...opts, realClock: true })
  let overlapped = false
  try {
    // --home-canvas: Home is the canvas, as in the Mac app (the web app's Home is the dashboard).
    if (opts.homeCanvas) await page.evaluate(() => window.localStorage.setItem('ltm-home-page-choice', 'canvas'))
    await open(page, base, from)
    // --scroll N: the shared scroller N px down before the switch, as Home scrolled to its Feed tile.
    if (opts.scroll) {
      await page.evaluate((y) => { const main = document.querySelector('main.ltm-app-main'); if (main) main.scrollTop = y }, opts.scroll)
      await page.waitForTimeout(300)
    }
    if (opts.shots) await page.screenshot({ path: `${opts.shots}/swap-from.png` })
    const root = new URL(base).pathname
    const frames = await page.evaluate(async ({ href }) => {
      const main = document.querySelector('main.ltm-app-main')
      const stage = main?.firstElementChild
      const seen = (el) => {
        for (let at = el; at && at !== main; at = at.parentElement) {
          const style = getComputedStyle(at)
          if (style.visibility !== 'visible' && at === el) return false
          if (style.opacity === '0' || style.display === 'none') return false
        }
        const box = el.getBoundingClientRect()
        return getComputedStyle(el).visibility === 'visible' && box.width > 0 && box.height > 0
      }
      const look = () => ({
        layers: stage ? [...stage.children].filter(seen).map((el) => el.getAttribute('data-ltm-kept-place') || el.firstElementChild?.className?.toString().slice(0, 40) || el.tagName) : [],
        frames: [...document.querySelectorAll('iframe, webview')].filter((el) => !el.closest('[aria-hidden="true"]') ? false : seen(el)).length,
        top: main ? Math.round(main.scrollTop) : null,
        // What the shell's own rules give the place in front: main's top inset, its snap, and
        // where the page's title sits (under the clock when the inset is gone).
        inset: main ? getComputedStyle(main).paddingTop : null,
        snap: main ? getComputedStyle(main).scrollSnapType : null,
        title: (() => { const h = [...document.querySelectorAll('main h1')].find(seen); return h ? Math.round(h.getBoundingClientRect().top) : null })(),
      })
      const out = [{ at: 0, ...look() }]
      const link = document.querySelector(`[data-ltm-nav-region="rail"] a[href="${href}"]`)
      const start = performance.now()
      if (link) link.click()
      else { window.history.pushState({}, '', href); window.dispatchEvent(new PopStateEvent('popstate')) }
      out.push({ at: 0, sync: true, ...look() })
      await new Promise((resolve) => {
        const tick = () => {
          out.push({ at: Math.round(performance.now() - start), ...look() })
          if (performance.now() - start < 1500) requestAnimationFrame(tick)
          else resolve()
        }
        requestAnimationFrame(tick)
      })
      return out
    }, { href: `${root}/${to}` })
    if (opts.shots) await page.screenshot({ path: `${opts.shots}/swap-to.png` })
    const bad = frames.filter((f) => f.layers.length > 1 || f.frames > 0)
    overlapped = bad.length > 0
    console.log(`before: ${JSON.stringify(frames[0])}`)
    console.log(`frames after the switch: ${frames.length - 1}, with two places or a hidden web view on screen: ${bad.length}`)
    for (const f of bad.slice(0, 5)) console.log(`  ${JSON.stringify(f)}`)
    console.log(`after: ${JSON.stringify(frames.at(-1))}`)
    reportErrors()
  } finally {
    await close()
  }
  if (overlapped) process.exitCode = 1
}
