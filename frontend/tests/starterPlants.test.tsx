// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { resetTabDataCachesOrch } from '@/services/orchestrators/tabDataOrch'
import { useTabLoadBlock, useTabThingsBlock } from '@/kit/DataKit'
import PlantPageBlock from '@/personal_extension/reference-tabs/starter-plants/PlantPageBlock'
import TodayPageBlock from '@/personal_extension/reference-tabs/starter-plants/TodayPageBlock'
import { LAST_WATERED, lastWateredDays, plants } from '@/personal_extension/reference-tabs/starter-plants/plantsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))

// The kit's writing box is the live editor, which needs a real page to type in: a plain one stands in.
vi.mock('@/kit/UIKit', async original => ({
  ...await original<object>(),
  ComposerBlock: ({ value, onChange, onSend, sendLabel, placeholder }: { value: string; onChange: (next: string) => void; onSend: () => void; sendLabel: string; placeholder: string }) => (
    <><textarea placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} /><button type="button" onClick={onSend}>{sendLabel}</button></>
  ),
}))

const at = (name: string) => `${plants.folder}/${name}/`
let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => {
  resetVaultFSInstance()
  resetTabDataCachesOrch()
  vault = createMemoryVaultFsBlock({
    [`${at('fern')}fern.md`]: '---\ntitle: Fern\n---\n',
    [`${at('fern')}watering.csv`]: 'id,day,note\na,2020-01-02,\n',
    // As another program left it, or iCloud half way: there, and not to be read
    [`${at('palm')}palm.md`]: '---\ntitle: Palm\n---\n',
    [`${at('palm')}watering.csv`]: 'nothing of a log\n',
    [`${at('ivy')}ivy.md`]: '---\ntitle: Ivy\n---\n',
  })
  setVaultFSInstance(vault.fs)
})
afterEach(cleanup)

function Today() {
  const garden = useTabThingsBlock(plants)
  const watered = useTabLoadBlock(LAST_WATERED)
  return <TodayPageBlock garden={garden} lastWatered={watered.value?.days ?? {}} unreadable={watered.value?.unreadable ?? []} isReading={watered.status === 'loading'} onOpenPlant={() => {}} onAdd={() => {}} onWater={async () => {}} onWatered={() => {}} />
}

describe('starter-plants: a watering log that cannot be read', () => {
  it('is told apart from a plant that was never watered', async () => {
    const { days, unreadable } = await lastWateredDays()
    expect(days).toEqual({ fern: '2020-01-02', ivy: null })
    expect(unreadable.map(file => file.path)).toEqual([`${at('palm')}watering.csv`])
  })

  it('is said on Today, and its plant is not called thirsty', async () => {
    render(<Today />)
    await waitFor(() => screen.getByText('Ivy'))
    expect(screen.queryByText('Palm')).toBeNull()
    expect(document.body.textContent).toContain('watering.csv')
  })
})

describe('starter-plants: the care journal', () => {
  it('keeps what is typed while the entry before it is still on its way to the file', async () => {
    let isThere = () => {}
    const held = new Promise<void>((done) => { isThere = done })
    const write = vault.fs.write.bind(vault.fs)
    vault.fs.write = async (path, text, base) => { if (path.endsWith('care.md')) await held; return write(path, text, base) }
    function Page() {
      const { things } = useTabThingsBlock(plants)
      const plant = things.find(thing => thing.id === 'fern') ?? null
      return <PlantPageBlock plant={plant} loading={!plant} onWatered={() => {}} onSetAside={() => {}} onEdit={() => {}} onPhoto={() => {}} onBack={() => {}} />
    }
    render(<MemoryRouter><Page /></MemoryRouter>)
    const box = await waitFor(() => screen.getByPlaceholderText(/Repotted/))
    fireEvent.change(box, { target: { value: 'Repotted it' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    fireEvent.change(box, { target: { value: 'Moved it' } })
    await act(async () => { isThere() })
    await waitFor(() => expect(vault.files.get(`${at('fern')}care.md`)).toContain('Repotted it'))
    expect((box as HTMLTextAreaElement).value).toBe('Moved it')
  })
})
