import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ net: {} }))

import { parseEarningsCallIndexBlock, parseEarningsCallPageBlock } from '../electron/src/lego_blocks/earningsCallsBlock'

describe('reading StockAnalysis pages', () => {
  it('lists the calls newest first', () => {
    const html = `<a href="/stocks/mu/transcripts/609470-q3-2026/">Q3</a><a href="/stocks/mu/transcripts/699706-q4-2026/">Q4</a>
      <a href="/stocks/mu/transcripts/699706-q4-2026/">again</a><a href="/stocks/amd/transcripts/1-q1-2026/">other</a>`
    expect(parseEarningsCallIndexBlock(html, 'mu')).toEqual([
      { slug: '699706-q4-2026', quarter: 4, fiscalYear: 2026 },
      { slug: '609470-q3-2026', quarter: 3, fiscalYear: 2026 },
    ])
  })

  it('reads the date and the speaker turns', () => {
    const html = `<h1 class="x">Earnings Call: Q4 2026</h1> <p class="text-sm font-semibold text-faded mt-1">Sep 30, 2026</p>
      <div id="transcript-panel-full">
        <div class="text-lg font-bold text-default">Operator</div>
        <p class="text-default"><span class="transcript-sentence">Welcome &amp; hello.</span> <span class="transcript-sentence">Please go ahead.</span></p>
        <div class="text-lg font-bold text-default">Sanjay Mehrotra</div>
        <p class="text-default"><span class="transcript-sentence">Record revenue.</span></p>
        <p class="text-default"><span class="transcript-sentence">Thank you.</span></p>
      </div>`
    expect(parseEarningsCallPageBlock(html)).toEqual({
      date: '2026-09-30',
      text: 'Operator: Welcome & hello. Please go ahead.\n\nSanjay Mehrotra: Record revenue.\n\nThank you.',
    })
    expect(parseEarningsCallPageBlock('<html>no transcript</html>')).toBeNull()
  })
})
