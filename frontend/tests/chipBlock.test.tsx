// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'

afterEach(cleanup)

describe('ChipBlock', () => {
  it('says whether it is on, with a check beside the colour', () => {
    const onClick = vi.fn()
    const { rerender } = render(<ChipBlock on={false} onClick={onClick}>Unread</ChipBlock>)
    const chip = screen.getByRole('button', { name: 'Unread' })
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    expect(chip.querySelector('svg')).toBeNull()
    fireEvent.click(chip)
    expect(onClick).toHaveBeenCalledOnce()
    rerender(<ChipBlock on onClick={onClick}>Unread</ChipBlock>)
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    expect(chip.querySelector('svg')).not.toBeNull()
  })

  it('is not a toggle without `on`', () => {
    render(<ChipBlock menu>Sources</ChipBlock>)
    expect(screen.getByRole('button').hasAttribute('aria-pressed')).toBe(false)
  })

  it('has a cross of its own that does not press the chip', () => {
    const onClick = vi.fn()
    const onRemove = vi.fn()
    render(<ChipBlock onClick={onClick} onRemove={onRemove}>garden</ChipBlock>)
    fireEvent.click(screen.getByRole('button', { name: 'Remove garden' }))
    expect(onRemove).toHaveBeenCalledOnce()
    expect(onClick).not.toHaveBeenCalled()
  })

  it('disabled, neither part can be pressed', () => {
    render(<ChipBlock disabled onClick={() => {}} onRemove={() => {}}>garden</ChipBlock>)
    for (const button of screen.getAllByRole('button')) expect((button as HTMLButtonElement).disabled).toBe(true)
  })

  it('has no fill and no edge when clear, and still fills when on', () => {
    const { rerender } = render(<ChipBlock clear menu>7d</ChipBlock>)
    const look = () => screen.getByRole('button').className.split(' ')
    expect(look()).toContain('bg-transparent')
    expect(look().filter(name => name.startsWith('shadow-'))).toEqual([])
    expect(look()).not.toContain('ltm-rest')
    rerender(<ChipBlock clear on>7d</ChipBlock>)
    expect(look()).toContain('ltm-on')
    expect(look()).not.toContain('bg-transparent')
  })
})

describe('ChipBadgeBlock', () => {
  it('is words, not a control, and keeps their case', () => {
    render(<ChipBadgeBlock tone="warning">Waiting for you</ChipBadgeBlock>)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Waiting for you').parentElement?.className).not.toContain('capitalize')
  })
})
