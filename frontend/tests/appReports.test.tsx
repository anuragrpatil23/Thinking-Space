// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

const device = vi.hoisted(() => ({ isIos: true }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<object>(),
  isCapacitorNative: () => device.isIos,
}))

const { default: SettingsVaultSectionBlock } = await import('@/components/lego_blocks/integrations/SettingsVaultSectionBlock')
const { setAppReportBlock } = await import('@/services/lego_blocks/units/appReportsBlock')

beforeEach(() => { device.isIos = true; setAppReportBlock({ unreadFiles: [] }) })

it('on an iPhone, Folder and sync says which files the last sync could not read, and why', () => {
  render(<SettingsVaultSectionBlock onRequestVaultSwitch={() => {}} />)
  expect(screen.queryByText(/could not be read/)).toBeNull()
  act(() => setAppReportBlock({ unreadFiles: Array.from({ length: 7 }, (_, n) => ({ path: `notes/${n}.md`, error: 'No access' })) }))
  expect(screen.getByText('7 files could not be read')).toBeTruthy()
  expect(screen.getByText('notes/4.md')).toBeTruthy()
  expect(screen.queryByText('notes/5.md')).toBeNull()
  expect(screen.getByText('and 2 more')).toBeTruthy()
})

it('on the Mac the top bar’s menu says it, and the page stays as it was', () => {
  device.isIos = false
  render(<SettingsVaultSectionBlock onRequestVaultSwitch={() => {}} />)
  act(() => setAppReportBlock({ unreadFiles: [{ path: 'a.md', error: 'No access' }] }))
  expect(screen.queryByText(/could not be read/)).toBeNull()
})
