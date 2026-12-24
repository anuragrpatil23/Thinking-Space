// Recorded answers for a page that uses kit.answers: build opens the page in a
// headless Chrome, lets it ask its own live source (the model in the page, or a
// server the person already runs) for every input on its `record` list that is
// not recorded yet, and keeps them in a data file beside the page
// (`<name>.answers.gz`), which every later build and check packs in. Node only.
//
// A page opened from a file has no origin a server on this computer would
// answer, so while recording, and only for the server the page names, this
// Chrome adds the header that lets the page read the answer. Nothing else is
// let through, and the app's own rules are not touched.

import * as fs from 'node:fs'
import * as zlib from 'node:zlib'
import { atomicWriteFileSyncBlock } from '../../../../electron/src/lego_blocks/atomicWriteBlock'
import { pathToFileURL } from 'node:url'
import { drawingAnswerKeyBlock, packDrawingAnswersBlock, readDrawingAnswersBlock, type DrawingAnswer, type DrawingRecordedBlock } from '../units/drawingAnswersBlock'
import { openHeadlessChromeBlock } from './headlessChromeBlock'

/** The recorded answers in a data file, or null when there is none. */
export function readDrawingAnswersFileBlock(file: string): DrawingRecordedBlock | null {
  if (!fs.existsSync(file)) return null
  return readDrawingAnswersBlock(new Uint8Array(zlib.gunzipSync(fs.readFileSync(file))))
}

const CHUNK = 256 * 1024

/**
 * Record what is missing. `page` is the packed page as a file. Returns what to
 * say; throws in plain words when there is nothing live to record from.
 */
export async function recordDrawingAnswersBlock(page: string, dataFile: string, o: { chrome?: string; again?: boolean; limit?: number; outside?: string } = {}): Promise<string[]> {
  const before = o.again ? null : readDrawingAnswersFileBlock(dataFile)
  const chrome = await openHeadlessChromeBlock({ width: 1200, height: 800, chrome: o.chrome, args: ['--enable-unsafe-webgpu'] })
  try {
    const { cdp, js } = chrome
    await cdp('Page.enable'); await cdp('Runtime.enable')
    let server = ''
    // only the server the page names, only while recording: answer its preflight, and let the page read its answers
    chrome.on('Fetch.requestPaused', (p: { requestId: string; request: { url: string; method: string }; responseStatusCode?: number; responseHeaders?: { name: string; value: string }[] }) => {
      const ours = server && p.request.url.startsWith(server)
      if (!ours) { void cdp('Fetch.continueRequest', { requestId: p.requestId }); return }
      const allow = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: 'content-type' }, { name: 'Access-Control-Allow-Methods', value: 'GET, POST' }]
      if (p.responseStatusCode === undefined && p.request.method === 'OPTIONS') { void cdp('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 204, responseHeaders: allow }); return }
      if (p.responseStatusCode === undefined) { void cdp('Fetch.continueRequest', { requestId: p.requestId, interceptResponse: true }); return }
      const headers = (p.responseHeaders ?? []).filter((h) => !/^access-control-/i.test(h.name)).concat(allow)
      void cdp('Fetch.continueResponse', { requestId: p.requestId, responseCode: p.responseStatusCode, responseHeaders: headers })
    })
    await cdp('Page.navigate', { url: 'about:blank' })
    // learn the server's address before the page first looks for it
    await cdp('Page.navigate', { url: pathToFileURL(page).href })
    for (let k = 0; k < 120 && !(await js<boolean>('!!window.__drawingAnswers')); k++) await new Promise((r) => setTimeout(r, 250))
    const wants = await js<{ record: unknown[]; server: string } | null>('window.__drawingAnswers ? { record: window.__drawingAnswers.record, server: window.__drawingAnswers.server ?? "" } : null')
    if (!wants) throw new Error('The page did not start kit.answers within 30 seconds.')
    if (wants.server) {
      server = wants.server
      await cdp('Fetch.enable', { patterns: [{ urlPattern: `${server}*`, requestStage: 'Request' }] })
      await cdp('Page.reload')
      for (let k = 0; k < 120 && !(await js<boolean>('!!window.__drawingAnswers')); k++) await new Promise((r) => setTimeout(r, 250))
    }
    const have = before ? [...before.answers.keys()] : []
    const missing = wants.record.filter((i) => !have.includes(drawingAnswerKeyBlock(i)))
    if (!missing.length) return before ? [`${before.answers.size} recorded answers, none missing (recorded ${before.about.date?.slice(0, 10) ?? 'at some time'} from ${before.about.source ?? 'somewhere unsaid'})`] : []
    const t = Date.now()
    const got = await js<{ count?: number; bytes?: number; failed?: string[]; error?: string }>(`window.__drawingAnswers.recordAll(${JSON.stringify(missing)}, ${JSON.stringify(have)})`, 30 * 60 * 1000)
    if (got.error) throw new Error(got.error)
    // the bytes come over in slices: a message of several MB is lost on the way (headlessChromeBlock)
    const parts: Buffer[] = []
    for (let at = 0; at < (got.bytes ?? 0); at += CHUNK) {
      const b64 = await js<string>(`(() => { const b = window.__recorded.subarray(${at}, ${at + CHUNK}); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) })()`)
      parts.push(Buffer.from(b64, 'base64'))
    }
    const fresh = readDrawingAnswersBlock(new Uint8Array(Buffer.concat(parts)))
    const all: { input: unknown; answer: DrawingAnswer }[] = [...(before?.answers.values() ?? []), ...fresh.answers.values()]
    const keep = new Set(wants.record.map(drawingAnswerKeyBlock))
    const kept = all.filter((a) => keep.has(drawingAnswerKeyBlock(a.input)))
    const raw = packDrawingAnswersBlock(fresh.about, kept)
    const gz = zlib.gzipSync(raw, { level: 9 })
    if (o.limit && o.outside && gz.length > o.limit) {
      const away = `${o.outside}/${dataFile.split('/').pop()}`
      atomicWriteFileSyncBlock(away, gz)
      throw new Error(`The recorded answers come to ${(gz.length / 1048576).toFixed(1)} MB packed, over the 20 MB a drawing may put in the vault, so they were written outside it: ${away}. Record fewer (which is yours to choose), or store them smaller (kit.answers store.shrink).`)
    }
    atomicWriteFileSyncBlock(dataFile, gz)
    const mixed = before && (before.about.weights !== fresh.about.weights || before.about.source !== fresh.about.source)
    return [
      `recorded ${fresh.answers.size} answers in ${((Date.now() - t) / 1000).toFixed(1)} s from ${fresh.about.source}${fresh.about.weights ? ` (weights ${fresh.about.weights.slice(0, 12)})` : ''}; ${kept.length} in all, ${(raw.length / 1048576).toFixed(1)} MB, ${(gz.length / 1048576).toFixed(1)} MB packed`,
      ...(fresh.about.lost ? [`stored smaller: ${fresh.about.lost}`] : []),
      ...(mixed ? ['the earlier answers came from another source or other weights; build with --again to record them all from this one'] : []),
      ...(got.failed ?? []).map((f) => `not recorded: ${f}`),
    ]
  } finally { await chrome.close() }
}
