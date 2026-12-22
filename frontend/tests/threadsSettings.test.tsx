// @vitest-environment jsdom
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkThreadsSettingsBlock, noThreadsSettingsBlock, readThreadsSettingsBlock, threadsRepoBlock, threadsSettingsOpeningsBlock, threadsSettingsPathBlock, writeThreadsSettingsBlock } from '../electron/src/lego_blocks/threadsSettingsCoreBlock'

vi.mock('@/services/lego_blocks/integrations/projectsStorageBlock', () => ({ readProjectsBlock: async () => [{ key: 'clinic' }] }))
// The real field is the app's editor, which jsdom cannot type in.
vi.mock('@/components/lego_blocks/units/ui/FieldsBlock', async original => ({
  ...await original<typeof import('@/components/lego_blocks/units/ui/FieldsBlock')>(),
  TextFieldBlock: ({ label, value, onChange }: { label?: string; value: string; onChange: (next: string) => void }) => <input aria-label={label} value={value} onChange={event => onChange(event.target.value)} />,
}))
import ThreadsSettingsBlock from '@/components/lego_blocks/integrations/ThreadsSettingsBlock'

describe('where conversations are kept', () => {
  let home = ''
  beforeEach(() => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-settings-')) })
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }))

  it('is nothing until chosen, and a file that cannot be read is not taken for that', () => {
    expect(readThreadsSettingsBlock(home)).toEqual(noThreadsSettingsBlock(home))
    expect(readThreadsSettingsBlock(home).keepOff).toBeNull()
    const chosen = checkThreadsSettingsBlock({ repo: 'https://github.com/ada/talks.git', person: ' Ada ', keepOff: ['clinic', 'clinic', ''], botFolder: '~/bot' }, home)
    expect(chosen).toEqual({ repo: 'ada/talks', person: 'Ada', keepOff: ['clinic'], botFolder: path.join(home, 'bot') })
    writeThreadsSettingsBlock(chosen, home)
    expect(readThreadsSettingsBlock(home)).toEqual(chosen)
    expect(fs.statSync(threadsSettingsPathBlock(home)).mode & 0o777).toBe(0o600)
    fs.writeFileSync(threadsSettingsPathBlock(home), '{')
    expect(() => readThreadsSettingsBlock(home)).toThrow()
  })

  it('takes only a repository name that cannot change an address or a query', () => {
    for (const bad of ['talks', 'ada/', 'ada/..', 'ada/talks/issues', 'ada/a"b', 'ada/a b', '../talks', 'a_da/x', 7, null]) expect(threadsRepoBlock(bad), String(bad)).toBeNull()
    expect(threadsRepoBlock('ada/my.talks_2')).toEqual({ owner: 'ada', name: 'my.talks_2' })
  })

  it('asks the person about what opens something up, and not about what closes it', () => {
    const from = { repo: 'ada/talks', person: 'Ada', keepOff: ['clinic'], botFolder: '/bot' }
    expect(threadsSettingsOpeningsBlock(from, { ...from, person: 'Al', keepOff: ['Clinic', 'more'] })).toEqual([])
    expect(threadsSettingsOpeningsBlock(from, { repo: 'eve/talks', person: 'Ada', keepOff: [], botFolder: '/else' }).join('\n')).toMatch(/eve\/talks[\s\S]*about clinic[\s\S]*\/else/)
  })
})

describe('Settings, Conversations on GitHub', () => {
  afterEach(() => { cleanup(); delete (window as { electronAPI?: unknown }).electronAPI })
  const offer = (save = vi.fn(async (next: unknown) => next)) => {
    ;(window as { electronAPI?: unknown }).electronAPI = { threadsSettingsRead: async () => ({ repo: '', person: '', keepOff: null, botFolder: '/bot' }), threadsSettingsSave: save }
    return save
  }

  /** The row does nothing until the choices have been read. */
  const openIt = () => waitFor(() => { fireEvent.click(screen.getByText('Threads repo')); screen.getByLabelText('Threads repo') })

  it('is not there outside the desktop app', () => {
    const { container } = render(<ThreadsSettingsBlock />)
    expect(container.textContent).toBe('')
  })

  it('cannot be saved until the person has said what stays off GitHub, even that nothing does', async () => {
    const save = offer()
    render(<ThreadsSettingsBlock />)
    await openIt()
    fireEvent.change(screen.getByLabelText('Threads repo'), { target: { value: 'ada/talks' } })
    fireEvent.change(screen.getByLabelText('What sessions call you'), { target: { value: 'Ada' } })
    const button = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
    expect(button().disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(button().disabled).toBe(false)
    fireEvent.click(button())
    await screen.findByText('ada/talks')
    expect(save).toHaveBeenCalledWith({ repo: 'ada/talks', person: 'Ada', keepOff: [], botFolder: '/bot' })
  })

  it('keeps the projects that stay off GitHub, offered from the person\'s own', async () => {
    const save = offer()
    render(<ThreadsSettingsBlock />)
    await openIt()
    fireEvent.change(screen.getByLabelText('Threads repo'), { target: { value: 'ada/talks' } })
    fireEvent.change(screen.getByLabelText('What sessions call you'), { target: { value: 'Ada' } })
    fireEvent.change(screen.getByLabelText('Projects that never go on GitHub'), { target: { value: 'cl' } })
    fireEvent.click(screen.getByRole('button', { name: 'clinic' }))
    expect(screen.queryByRole('checkbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Never there: clinic')
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ keepOff: ['clinic'] }))
  })

  it('says why it could not be saved, without the name of the call', async () => {
    offer(vi.fn(async () => { throw new Error("Error invoking remote method 'threadsSettings:save': Error: A repo is written owner/name.") }))
    render(<ThreadsSettingsBlock />)
    await openIt()
    fireEvent.change(screen.getByLabelText('Threads repo'), { target: { value: 'talks' } })
    fireEvent.change(screen.getByLabelText('What sessions call you'), { target: { value: 'Ada' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('A repo is written owner/name.')
  })
})
