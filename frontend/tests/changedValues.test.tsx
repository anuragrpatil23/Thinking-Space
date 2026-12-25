// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { loadTabLogOrch, resetTabDataCachesOrch, updateTabLogRowOrch } from '@/services/orchestrators/tabDataOrch'
import { changedValuesBlock, useTabLogBlock } from '@/kit/DataKit'
import EntryDialogBlock from '@/personal_extension/reference-tabs/starter-daily-log/EntryDialogBlock'
import { weightLog } from '@/personal_extension/reference-tabs/starter-daily-log/weightLogBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))
afterEach(cleanup)

it('gives what is not as it was, a list by what is in it', () => {
  expect(changedValuesBlock({ title: 'Dune', tags: ['a', 'b'], pages: 3, id: 'x' }, { title: 'Dune', tags: ['a', 'b'], pages: null })).toEqual({ pages: null })
})

it('a form that was open meanwhile does not put back what was changed elsewhere', async () => {
  resetVaultFSInstance()
  resetTabDataCachesOrch()
  setVaultFSInstance(createMemoryVaultFsBlock({ [weightLog.path]: 'id,day,kg,note\na,2026-12-01,70.5,\n' }).fs)
  const closed = vi.fn()
  const [entry] = (await loadTabLogOrch(weightLog)).rows
  function Page() { return <EntryDialogBlock entry={entry} log={useTabLogBlock(weightLog)} onClose={closed} /> }
  render(<Page />)
  // Another window, or an agent, writes the note while the weight is being put right here
  await updateTabLogRowOrch(weightLog, 'a', { note: 'After the run' })
  fireEvent.change(screen.getByLabelText('Weight'), { target: { value: '71.2' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save entry' }))
  await waitFor(() => expect(closed).toHaveBeenCalled())
  expect((await loadTabLogOrch(weightLog)).rows).toEqual([{ id: 'a', day: '2026-12-01', kg: 71.2, note: 'After the run' }])
})
