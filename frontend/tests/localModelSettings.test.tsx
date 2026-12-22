// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LocalModelSettingsBlock from '@/components/lego_blocks/integrations/LocalModelSettingsBlock'
import { useLocalModelBlock } from '@/components/lego_blocks/hooks/shared/useLocalModelBlock'
import { forgetLocalServerBlock } from '@/services/lego_blocks/integrations/intelligence/localModelBlock'

// Settings ▸ AI ▸ Local model against a made-up server: what a person reads in each state, and
// that it follows the server when the window gets focus back.

const QWEN4 = 'mlx-community/Qwen4-35B-A3B-4bit'
const saved = vi.hoisted(() => ({ model: '' }))
vi.mock('@/services/lego_blocks/integrations/aiKeysClientBlock', () => {
  const local = () => ({ saved: true, hasKey: false, hint: '', baseUrl: 'http://127.0.0.1:1234/v1', model: saved.model })
  return { startAiKeysBlock: async () => {}, knownAiKeysBlock: () => ({ local: local() }), localAiServerBlock: local, requestAiBlock: () => fetch('http://127.0.0.1:1234/v1/models') }
})

let status: Record<string, unknown> | null = null
beforeEach(() => {
  saved.model = ''
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (!status) throw new TypeError('fetch failed')
    const { engine } = status as { engine: { model: string } }
    return new Response(JSON.stringify(url.includes(':1233/') ? status : { data: [{ id: engine.model, owned_by: 'mlx-omlx' }] }))
  }))
  forgetLocalServerBlock()
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const ready = (engine: Record<string, unknown>, more = {}) => ({ state: 'ready', ready: true, engine, ...more })

function Page({ onUseLoaded }: { onUseLoaded?: () => void }) {
  const { local, checking, refresh } = useLocalModelBlock()
  return <LocalModelSettingsBlock local={local} checking={checking} onCheck={() => { void refresh() }} onUseLoaded={onUseLoaded} thinking={undefined} onThinking={() => {}} />
}

describe('the local model in Settings', () => {
  it('says what answers, how much it reads and why, and which models there are', async () => {
    status = ready({ model: QWEN4, name: 'omlx', context_window: 1_048_576 }, {
      available_models: [{ id: QWEN4, size_bytes: 32_100_000_000, can_load: true }, { id: 'org/gemma-4-26b', can_load: false, why_not: 'Not enough memory' }],
    })
    render(<Page />)
    expect(await screen.findByText('oMLX at 127.0.0.1:1234')).toBeTruthy()
    expect(screen.getByText('Ready')).toBeTruthy()
    expect(screen.getByText('From this app’s own list. The model’s maximum is 1,048,576, not tested on this Mac.')).toBeTruthy()
    expect(screen.getByText('2, one loaded')).toBeTruthy()
    expect(screen.getByText('29.9 GB')).toBeTruthy()
    // No size was given for this one, so none is shown.
    expect(screen.getAllByText(/ GB$/)).toHaveLength(1)
    expect(screen.getByText('Can’t be loaded: Not enough memory')).toBeTruthy()
    expect(screen.queryByText('Use whatever is loaded')).toBeNull()
  })

  it('says so when the saved model is not the one loaded, and nobody knows it', async () => {
    saved.model = 'mlx-community/Qwen3.8-27B-4bit'
    status = ready({ model: 'org/Some-New-Model-40B', name: 'mlx-vlm', is_fallback: true })
    const use = vi.fn()
    render(<Page onUseLoaded={use} />)
    const button = await screen.findByText('Use whatever is loaded')
    act(() => button.click())
    expect(use).toHaveBeenCalled()
    expect(screen.getByText('Unknown model: assuming it reads 8,000 tokens.')).toBeTruthy()
    expect(screen.getByText('The usual engine kept failing, so the spare one is running.')).toBeTruthy()
  })

  it('follows the server when the window gets focus back', async () => {
    status = null
    render(<Page />)
    expect(await screen.findByText('The server is not running.')).toBeTruthy()
    expect(screen.queryByText('What it can do')).toBeNull()
    status = ready({ model: QWEN4 })
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect((await screen.findAllByText('Qwen4 35B A3B')).length).toBeGreaterThan(0)
    expect(screen.queryByText('The server is not running.')).toBeNull()
  })
})
