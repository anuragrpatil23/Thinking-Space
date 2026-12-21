// @vitest-environment jsdom
// check: which button --press means, the steps it is asked for (0 is the page as it opens), and what --hide keeps.
import { describe, expect, it } from 'vitest'
import { drawingCoverPlanBlock, drawingHideCssBlock, drawingPickButtonBlock, drawingPressScriptBlock, drawingStepsBlock, isDrawingOpeningBlock, type DrawingButtonBlock } from '@/services/lego_blocks/units/drawingCheckBlock'

// text is textContent: a <span>2</span> runs into the words after it
const b = (words: string, aria = ''): DrawingButtonBlock => ({ text: words.replace(/^(\d+) /, '$1'), aria, words })

describe('--press', () => {
  it('takes the whole text first, then the words without a number or badge, then a unique part', () => {
    const tabs = [b('1 Structure'), b('2 Set it moving'), b('3 What it costs')]
    expect(drawingPickButtonBlock('2Set it moving', tabs)).toEqual({ at: 1 })
    expect(drawingPickButtonBlock('Set it moving', tabs)).toEqual({ at: 1 })
    expect(drawingPickButtonBlock('costs', tabs)).toEqual({ at: 2 })
    expect(drawingPickButtonBlock('Zoom in', [b('+', 'Zoom in'), b('Run')])).toEqual({ at: 0 })
    expect(drawingPickButtonBlock('Nothing', tabs)).toBeNull()
  })
  it('presses none when it could be more than one, and says which', () => {
    expect(drawingPickButtonBlock('Step', [b('Next step'), b('Previous step')])).toEqual({ many: ['next step', 'previous step'] })
    // an exact match wins over a part of another
    expect(drawingPickButtonBlock('Run', [b('Run'), b('Run again')])).toEqual({ at: 0 })
  })
  it('runs inside a page as it is written', () => {
    document.body.innerHTML = '<button id="a"><span>1</span>Structure</button><button id="b"><span>2</span>Set it moving</button>'
    let pressed = ''
    document.querySelectorAll('button').forEach((e) => { e.addEventListener('click', () => { pressed = e.id }) })
    const run = (label: string) => new Function(`return ${drawingPressScriptBlock(label)}`)()
    expect(run('Set it moving')).toEqual({ pressed: true })
    expect(pressed).toBe('b')
    expect(run('S')).toEqual({ pressed: false, many: ['1 structure', '2 set it moving'] })
  })
})

describe('the steps asked for', () => {
  it('reads lists and ranges, keeps 0 for the page as it opens, and "all"', () => {
    expect(drawingStepsBlock('0')).toEqual([0])
    expect(drawingStepsBlock('0,2-4,9')).toEqual([0, 2, 3, 4, 9])
    expect(drawingStepsBlock('all')).toBe('all')
    expect(drawingStepsBlock(undefined)).toBeNull()
    expect(drawingStepsBlock('x,-1')).toEqual([])
  })
  it('a cover can be the page as it opens', () => {
    expect(drawingCoverPlanBlock('as it opens')).toEqual([{ kind: 'step', step: 'as it opens' }])
    expect(isDrawingOpeningBlock('0') && isDrawingOpeningBlock('As it opens')).toBe(true)
    expect(isDrawingOpeningBlock('10')).toBe(false)
  })
})

describe('--hide', () => {
  it('"all" keeps every canvas and svg, "stage" only the one check marks, else hides what it names', () => {
    expect(drawingHideCssBlock('all')).toContain('canvas,svg,svg *{visibility:visible')
    expect(drawingHideCssBlock('stage')).toBe('*{visibility:hidden!important}[data-check-keep],[data-check-keep] *{visibility:visible!important}')
    expect(drawingHideCssBlock('#panel,.card')).toBe('#panel,.card{visibility:hidden!important}')
  })
})
