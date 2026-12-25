// Is the drawn caret where the browser's own would be? `npm run look -- caret-place [part of a case's name …] [--url URL]`
//
// Lays out fields of every kind the app has, and for each place in their text compares two things: where the app says
// the caret is (nativeCaretBlock.ts) and where the browser paints its own, read from a picture, to half a pixel.
// A place the app gives back to the browser is counted, not judged: nothing can be wrong there.

/* global document, getComputedStyle, requestAnimationFrame, createImageBitmap, OffscreenCanvas, Blob, Uint8Array, atob */

const SANS = 'font:14px/20px system-ui'
const FRAME = 'box-sizing:border-box;border:1px solid #ccc;padding:0 10px;height:32px;width:220px'
const LONG = 'the tide turns over the grey stones and the harbour lights come on'
const CASES = [
  ['a plain field', 'input', `${SANS};${FRAME}`, 'Tide tables, AVATAR'],
  ['the system font, larger', 'input', `font:17px system-ui;${FRAME}`, 'WAVE to you'],
  ['scrolled sideways', 'input', `${SANS};${FRAME}`, LONG],
  ['a search', 'input', `${SANS};${FRAME};padding-left:32px`, 'garden plan', { type: 'search' }],
  ['a search, scrolled', 'input', `${SANS};${FRAME};padding-left:32px`, LONG, { type: 'search' }],
  ['letter spacing', 'input', `${SANS};${FRAME};letter-spacing:.12em`, 'NVDA 180C'],
  ['tabular figures', 'input', `${SANS};${FRAME};font-variant-numeric:tabular-nums`, '1,111.17'],
  ['to the right', 'input', `${SANS};${FRAME};text-align:right`, '1,204.50'],
  ['to the right, no margin', 'input', `${SANS};border:0;padding:0;width:120px;text-align:right`, '1,204.50'],
  ['to the right, scrolled', 'input', `${SANS};${FRAME};text-align:right;width:90px`, LONG.slice(0, 30)],
  ['in the middle', 'input', `${SANS};${FRAME};text-align:center`, 'Saturday'],
  ['no margin', 'input', `${SANS};border:0;padding:0;width:150px`, 'A title in place'],
  ['fixed width', 'input', `font:13px ui-monospace,Menlo;${FRAME}`, 'parent: [[Tide]]'],
  ['capitals', 'input', `${SANS};${FRAME};text-transform:uppercase`, 'brk straße'],
  ['accents, emoji, Chinese', 'input', `${SANS};${FRAME}`, 'né 👩‍🌾 潮汐表 ok'],
  ['serif, with ligatures', 'input', `font:18px Georgia;${FRAME}`, 'office waffle'],
  ['a width that is no whole number', 'input', `${SANS};${FRAME};width:173.37px;padding:0 7.3px`, 'harbour lights'],
  ['Hebrew (the browser keeps it)', 'input', `${SANS};${FRAME}`, 'שלום a'],
  ['lines', 'textarea', `${SANS};box-sizing:border-box;border:1px solid #ccc;padding:8px 12px;width:240px;height:130px;resize:none`, `${LONG}\n\n  two\tspaces\nend`],
  ['lines, scrolled', 'textarea', `${SANS};box-sizing:border-box;border:1px solid #ccc;padding:8px 12px;width:200px;height:64px;resize:none`, `${LONG}, ${LONG}\nend\n`],
  ['lines, in the middle', 'textarea', `font:17px/1.6 system-ui;border:0;padding:0;width:210px;height:120px;resize:none;text-align:center`, LONG],
  ['lines, long words', 'textarea', `${SANS};border:0;padding:4px;width:110px;height:120px;resize:none`, 'https://example.org/averylongaddress/of-things and on'],
  ['on a board made larger', 'input', `${SANS};${FRAME}`, 'Tide tables', { scale: 1.5 }],
]

/** The box of the magenta one in a picture, in page pixels. */
async function redIn(page, clip) {
  const shot = (await page.screenshot({ clip, caret: 'initial' })).toString('base64')
  return page.evaluate(async ({ shot, clip }) => {
    const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(shot), (c) => c.charCodeAt(0))]))
    const canvas = new OffscreenCanvas(picture.width, picture.height)
    const ctx = canvas.getContext('2d')
    ctx.drawImage(picture, 0, 0)
    const { data } = ctx.getImageData(0, 0, picture.width, picture.height)
    const per = picture.width / clip.width
    let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1]
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] - data[i + 1] < 60 || data[i + 2] - data[i + 1] < 60 || data[i] < 170) continue
      const x = (i / 4) % picture.width
      const y = Math.floor(i / 4 / picture.width)
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1)
    }
    return x1 < 0 ? null : { x: clip.x + x0 / per, y: clip.y + y0 / per, bottom: clip.y + y1 / per }
  }, { shot, clip })
}

/** What happens to it as someone works. Each line is a thing that would leave two carets, none, or one in the wrong place. */
async function checkBehaviour(page) {
  let wrong = 0
  const say = (name, isRight, more = '') => { if (!isRight) wrong += 1; console.log(`${isRight ? 'ok   ' : 'WRONG'} ${name}${more && ` (${more})`}`) }
  const state = () => page.evaluate(() => {
    const field = document.querySelector('#caret-bench > *')
    if (!field) return { copies: document.querySelectorAll('body > div[aria-hidden][style*="layout style"]').length }
    return { drawn: field.getAttribute('data-ltm-caret'), x: Number.parseFloat(field.style.getPropertyValue('--ltm-caret-x')), left: field.style.cssText.includes('--ltm'), own: getComputedStyle(field).caretColor, copies: document.querySelectorAll('body > div[aria-hidden][style*="layout style"]').length }
  })
  const anew = async (value = '') => {
    await page.evaluate((value) => {
      document.getElementById('caret-bench')?.remove()
      const host = Object.assign(document.createElement('div'), { id: 'caret-bench', innerHTML: `<input data-caret style="${'font:14px/20px system-ui;box-sizing:border-box;border:1px solid #ccc;padding:0 10px;height:32px;width:220px;background:#fff;color:#000'}">` })
      host.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff'
      document.body.append(host)
      host.firstChild.value = value
    }, value)
    await page.locator('#caret-bench > input').click()
    await page.waitForTimeout(150)
  }
  await anew()
  await page.keyboard.type('tide')
  await page.waitForTimeout(150)
  let now = await state()
  say('typing: ours is drawn and glides, the browser’s is see-through', now.drawn === 'glide' && now.own === 'rgba(0, 0, 0, 0)', JSON.stringify(now))
  await page.keyboard.press('Shift+ArrowLeft')
  await page.waitForTimeout(100)
  say('a selection: none of ours', (await state()).drawn === null)
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(100)
  say('and back after it', (await state()).drawn !== null)
  const before = (await state()).x
  await page.evaluate(() => { const field = document.querySelector('#caret-bench > *'); field.setAttribute('value', 'a much longer tide'); field.value = 'a much longer tide' })
  await page.waitForTimeout(100)
  now = await state()
  say('a value the page puts in moves it', now.x > before + 20, `${before} to ${now.x}`)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.imeSetComposition', { text: 'かな', selectionStart: 2, selectionEnd: 2 })
  await page.waitForTimeout(100)
  say('an input method at work: the browser’s own', (await state()).drawn === null)
  await cdp.send('Input.insertText', { text: '仮名' })
  await page.waitForTimeout(100)
  say('and ours after it', (await state()).drawn !== null)
  await page.evaluate(() => { document.querySelector('#caret-bench > *').style.width = '300px' })
  await page.evaluate(() => { document.querySelector('#caret-bench > *').type = 'password' })
  await page.waitForTimeout(100)
  say('turned into a password: the browser’s own', (await state()).drawn === null)
  await anew('tide')
  await page.evaluate(() => document.activeElement.blur())
  await page.waitForTimeout(100)
  now = await state()
  say('without the keyboard nothing is left on the field or the page', now.drawn === null && !now.left && now.copies === 0, JSON.stringify(now))
  await anew('tide')
  await page.evaluate(() => document.getElementById('caret-bench').remove())
  await page.waitForTimeout(1500)
  say('a field taken off the page leaves nothing', (await state()).copies === 0)
  return wrong
}

export async function checkCaretPlaces(opts, { openSession }) {
  const { page, base, close, reportErrors } = await openSession({ ...opts, realClock: true })
  let wrong = 0
  try {
    await page.goto(`${base}/settings`)
    await page.waitForTimeout(3000)
    for (const [name, tag, css, value, { type, scale = 1 } = {}] of CASES.filter(([name]) => opts.pages[0] === '' || opts.pages.some((part) => name.includes(part)))) {
      const box = await page.evaluate(({ tag, css, value, type, scale }) => {
        document.getElementById('caret-bench')?.remove()
        const host = Object.assign(document.createElement('div'), { id: 'caret-bench' })
        host.style.cssText = `position:fixed;inset:0;z-index:99999;background:#fff;color:#000`
        const field = document.createElement(tag)
        field.setAttribute('data-caret', '')
        if (type) field.type = type
        field.style.cssText = `${css};position:absolute;left:40px;top:40px;background:#fff;color:#000;outline:0;transform:scale(${scale});transform-origin:0 0`
        field.value = value
        host.append(field)
        document.body.append(host)
        field.focus()
        const b = field.getBoundingClientRect()
        return { x: b.x - 6, y: b.y - 6, width: Math.ceil(b.width) + 12, height: Math.ceil(b.height) + 12 }
      }, { tag, css, value, type, scale })
      await page.waitForTimeout(250)
      const off = []
      let [judged, native] = [0, 0]
      // Between letters as a person sees them: no key stops inside one emoji of several parts.
      const places = [...new Intl.Segmenter().segment(value)].map(({ segment }) => segment).reduce((all, letter) => [...all, all.at(-1) + letter.length], [0])
      for (const at of places.filter((_, i) => tag === 'input' || i % 3 === 0 || i > places.length - 6)) {
        const ours = await page.evaluate(async ({ at, scale }) => {
          const field = document.querySelector('#caret-bench > *')
          field.style.removeProperty('caret-color')
          field.focus()
          field.setSelectionRange(at, at)
          const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
          await drawn()
          // Setting the caret does not scroll to it, as a key does.
          if (field.localName === 'textarea') { field.scrollTop = Number.parseFloat(field.style.getPropertyValue('--ltm-caret-y')) - 20; await drawn() }
          if (!field.hasAttribute('data-ltm-caret')) return null
          const style = getComputedStyle(field)
          const b = field.getBoundingClientRect()
          const px = (v) => Number.parseFloat(style.getPropertyValue(v))
          const [x, y, h] = [px('--ltm-caret-x'), px('--ltm-caret-y') - (field.localName === 'textarea' ? field.scrollTop : 0), px('--ltm-caret-h')]
          const place = { x: b.x + (px('border-left-width') + x + 0.6) * scale, y: b.y + (px('border-top-width') + y) * scale, h: h * scale }
          field.style.setProperty('caret-color', 'rgb(255,0,255)', 'important')
          document.getElementById('ltm-caret-rules').disabled = true
          return place
        }, { at, scale })
        if (!ours) { native += 1; continue }
        let red = null
        for (let turn = 0; !red && turn < 8; turn += 1) { red = await redIn(page, box); if (!red) await page.waitForTimeout(150) }
        await page.evaluate(() => { document.getElementById('ltm-caret-rules').disabled = false })
        judged += 1
        if (!red) off.push(`${at}: the browser shows none, ours at ${ours.x.toFixed(1)}`)
        else if (Math.abs(red.x - ours.x) > 1.6 * scale || Math.abs(red.y - ours.y) > 1.5 * scale || Math.abs(red.bottom - ours.y - ours.h) > 2.5 * scale) off.push(`${at}: ${red.x.toFixed(1)},${red.y.toFixed(1)}–${red.bottom.toFixed(1)}, ours ${ours.x.toFixed(1)},${ours.y.toFixed(1)}–${(ours.y + ours.h).toFixed(1)}`)
      }
      if (judged === 0 && !name.includes('the browser keeps it')) off.push('none was drawn by the app')
      wrong += off.length
      console.log(`${off.length ? 'WRONG' : 'ok   '} ${name}: ${Math.max(0, judged - off.length)} of ${judged} places right, ${native} left to the browser${off.length ? `\n      ${off.slice(0, 6).join('\n      ')}` : ''}`)
    }
    if (opts.pages[0] === '' || opts.pages.includes('behaviour')) wrong += await checkBehaviour(page)
  } finally {
    reportErrors()
    await close()
  }
  if (wrong) process.exitCode = 1
}
