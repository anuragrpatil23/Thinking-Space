// The row over a mounted diagram that says what goes into the model: which input, the words written so far one
// at a time, the attention head in front, and the example of the batch. It asks; the mount keeps the state.
import { modelDiagramButtonBlock as button, modelDiagramElBlock as el } from './modelDiagramDomBlock'
import type { ModelDiagramSceneBlock } from './modelDiagramSceneBlock'

export function createModelDiagramInputRowBlock({ inputs, inputsName, inApp, onInput, onPass, onShowNew, onHead, onExample }: {
  inputs: string[]
  /** What an input is called here: a prompt, a run. */
  inputsName: string
  inApp: boolean
  onInput: (name: string) => void
  /** Write the next word, take the last one back, or start over. */
  onPass: (step: 1 | -1 | 'start') => void
  onShowNew: () => void
  onHead: (step: 1 | -1) => void
  onExample: (example: number) => void
}) {
  const inputBtns = new Map<string, HTMLButtonElement>()
  const passLabel = el('span', 'l'), writtenEl = el('b', 'mono'), nextEl = el('b', 'mono nxt')
  const writeBtn = button('Write the next word', () => onPass(1))
  const overBtn = button('Start over', () => onPass(inApp ? -1 : 'start')), tokensEl = el('span', '')
  const showBtn = button('Show what the new token touches', onShowNew)
  const passGroup = el('div', 'g'), wroteGroup = el('div', 'g')
  // the head in front of an attention step
  const headGroup = el('div', 'g'), headLabel = el('span', 'l')
  if (inApp) {
    const hp = button('\u2039', () => onHead(-1)), hn = button('\u203A', () => onHead(1))
    hp.title = 'Previous head'; hp.setAttribute('aria-label', 'Previous head'); hn.title = 'Next head'; hn.setAttribute('aria-label', 'Next head')
    headLabel.className = 'v'; passLabel.className = 'v'
    headGroup.classList.add('pager'); headGroup.append(el('span', 'l', 'Head'), hp, headLabel, hn)
  } else headGroup.append(headLabel, button('Previous head', () => onHead(-1)), button('Next head', () => onHead(1)))
  headGroup.hidden = true
  // which example of the batch is drawn
  const exGroup = el('div', 'g'), exLabel = el('span', 'l'), exRange = el('input')
  exRange.type = 'range'; exRange.min = '1'; exRange.step = '1'; exRange.setAttribute('aria-label', 'Example in the batch')
  exRange.addEventListener('input', () => { onExample(Number(exRange.value) - 1) })
  exGroup.append(exLabel, exRange); exGroup.hidden = true
  const inputGroups: HTMLElement[] = []
  if (inputs.length) {
    const g = el('div', 'g join'); g.appendChild(el('span', 'l', inputsName))
    for (const name of inputs) { const b = button(name, () => onInput(name)); inputBtns.set(name, b); g.appendChild(b) }
    if (inApp) {
      // one word at a time, forwards or back: the same stepper as the heads
      writeBtn.textContent = '\u203A'; writeBtn.title = 'Write the next word'; writeBtn.setAttribute('aria-label', 'Write the next word')
      overBtn.textContent = '\u2039'; overBtn.title = 'Take the last word back'; overBtn.setAttribute('aria-label', 'Take the last word back')
      tokensEl.className = 'v dim'; passGroup.append(tokensEl)
    } else passGroup.append(passLabel, writeBtn, overBtn, showBtn)
    // in the app one control: what is written, the word that comes next, and an arrow either side to take a word back or write it
    if (inApp) wroteGroup.append(overBtn, el('span', 'l', 'Written so far'), writtenEl, el('span', 'l', 'Next word'), nextEl, writeBtn)
    else wroteGroup.append(el('span', 'l', 'Written so far'), writtenEl, el('span', 'l', 'Next word'), nextEl)
    wroteGroup.classList.add('readout')
    inputGroups.push(...(inApp ? [g, wroteGroup, passGroup] : [g, passGroup, wroteGroup]))
  }
  headGroup.classList.add('right')
  return {
    inputGroups, sideGroups: [headGroup, exGroup],
    update(scene: ModelDiagramSceneBlock, input: string | null, showNew: boolean) {
      for (const [name, b] of inputBtns) b.setAttribute('aria-pressed', name === input ? 'true' : 'false')
      const hs = scene.heads
      headGroup.hidden = !hs
      if (hs) headLabel.textContent = `${inApp ? '' : 'Head '}${hs.head + 1} of ${hs.count}${hs.saved.length && !hs.saved.includes(hs.head) ? ' (its numbers were not saved)' : ''}`
      const ex = scene.examples
      exGroup.hidden = !ex
      if (ex) { exLabel.textContent = `Example ${ex.index + 1} of ${ex.count} in the batch`; exRange.max = String(ex.count); exRange.value = String(ex.index + 1) }
      const ps = scene.passes
      wroteGroup.hidden = !ps
      passGroup.hidden = !ps || ps.count <= 1
      if (inApp) { writeBtn.hidden = overBtn.hidden = !ps || ps.count <= 1 }
      if (ps) {
        passLabel.textContent = inApp ? `${ps.pass} of ${ps.count - 1}` : `Pass ${ps.pass + 1} of ${ps.count}: ${scene.tokens.length} tokens go in`
        writeBtn.disabled = ps.pass >= ps.count - 1; overBtn.disabled = ps.pass === 0; tokensEl.textContent = `${ps.pass} of ${ps.count - 1} words \u00B7 ${scene.tokens.length} tokens read`
        showBtn.setAttribute('aria-pressed', showNew ? 'true' : 'false'); if (inApp) showBtn.setAttribute('aria-checked', showNew ? 'true' : 'false')
        const wr = ps.written.join(' ')
        // in the app the control keeps its width as words are added: a long run shows its end
        writtenEl.textContent = !ps.written.length ? '(nothing yet)' : inApp && wr.length > 24 ? `\u2026${wr.slice(-23)}` : wr; writtenEl.title = wr; nextEl.textContent = ps.next
      }
    },
  }
}
