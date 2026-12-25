// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { loadTabLogOrch, resetTabDataCachesOrch } from '@/services/orchestrators/tabDataOrch'
import { useTabLogBlock } from '@/kit/DataKit'
import OverviewPageBlock from '@/personal_extension/reference-tabs/starter-daily-log/OverviewPageBlock'
import { weightLog } from '@/personal_extension/reference-tabs/starter-daily-log/weightLogBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))
afterEach(cleanup)

it('a second press while the entry is being saved does not add it twice, and what is typed next stays', async () => {
  resetVaultFSInstance()
  resetTabDataCachesOrch()
  const vault = createMemoryVaultFsBlock()
  const write = vault.fs.write.bind(vault.fs)
  let isThere = () => {}
  const held = new Promise<void>((done) => { isThere = done })
  vault.fs.write = async (path, text, base) => { await held; return write(path, text, base) }
  setVaultFSInstance(vault.fs)
  function Page() { return <OverviewPageBlock log={useTabLogBlock(weightLog)} entries={[]} goalKg={null} range="all" onRangeChange={() => {}} onSetGoal={() => {}} /> }
  render(<Page />)
  const weight = screen.getByLabelText('Weight') as HTMLInputElement
  fireEvent.change(weight, { target: { value: '70.1' } })
  const form = weight.form!
  fireEvent.submit(form)
  fireEvent.submit(form)
  fireEvent.change(weight, { target: { value: '69.8' } })
  await act(async () => { isThere() })
  await waitFor(async () => expect((await loadTabLogOrch(weightLog)).rows.map(row => row.kg)).toEqual([70.1]))
  await act(async () => { await new Promise(done => setTimeout(done, 50)) })
  expect((await loadTabLogOrch(weightLog)).rows.map(row => row.kg)).toEqual([70.1])
  expect(weight.value).toBe('69.8')
})
