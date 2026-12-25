// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { resetTabDataCachesOrch } from '@/services/orchestrators/tabDataOrch'
import { useTabLoadBlock, useTabThingsBlock } from '@/kit/DataKit'
import TodayPageBlock from '@/personal_extension/reference-tabs/starter-plants/TodayPageBlock'
import { LAST_WATERED, lastWateredDays, plants } from '@/personal_extension/reference-tabs/starter-plants/plantsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))

const at = (name: string) => `${plants.folder}/${name}/`
beforeEach(() => {
  resetVaultFSInstance()
  resetTabDataCachesOrch()
  const vault = createMemoryVaultFsBlock({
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
