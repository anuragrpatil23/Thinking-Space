// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FileDropBlock } from '@/kit/DataKit'
import { untilBlock } from './helpers/untilBlock'

const seen = vi.hoisted(() => ({ outcome: 'saved', notices: [] as string[] }))
vi.mock('@/services/orchestrators/tabFilesOrch', async original => ({
  ...(await original<object>()),
  saveTabFilesOrch: async (_tab: string, _folder: string, files: Array<{ name: string }>) => files.map(({ name }) => ({ name, path: name, outcome: seen.outcome, reason: null })),
}))
vi.mock('@/services/lego_blocks/units/tabNoticeBlock', async original => ({
  ...(await original<object>()),
  showTabNoticeBlock: ({ text }: { text: string }) => { seen.notices.push(text) },
}))

afterEach(() => { cleanup(); seen.notices = []; seen.outcome = 'saved' })

/** jsdom's File has no arrayBuffer. */
const bill = () => Object.assign(new File(['x'], 'bill.pdf'), { arrayBuffer: async () => new ArrayBuffer(1) })
async function drop(quiet: boolean) {
  const saved = vi.fn()
  render(<FileDropBlock tab="bills" folder="personal-tabs/bills/files" onSaved={saved} quiet={quiet} />)
  fireEvent.drop(screen.getByText('Drop files here').parentElement!, { dataTransfer: { types: ['Files'], files: [bill()] } })
  await untilBlock(() => expect(saved).toHaveBeenCalledOnce())
}

describe('files dropped on a tab', () => {
  it('are announced once: by the piece, or by a tab that has more to say', async () => {
    await drop(false)
    expect(seen.notices).toEqual(['Saved 1 file'])
    cleanup()
    await drop(true)
    expect(seen.notices).toHaveLength(1)
  })

  it('are never lost in silence', async () => {
    seen.outcome = 'failed'
    await drop(true)
    expect(seen.notices).toEqual(['1 could not be saved'])
  })
})
