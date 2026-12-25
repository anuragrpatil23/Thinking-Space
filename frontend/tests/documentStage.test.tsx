// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { clampExplorerWidthBlock } from '@/components/lego_blocks/hooks/shared/useExplorerWidthBlock'
import { useDocumentStageBlock } from '@/components/lego_blocks/hooks/shared/useDocumentStageBlock'
import {
  mountDocumentBlock,
  moveMountedDocumentsBlock,
  unmountDocumentsBlock,
  type MountedDocumentBlock,
} from '@/services/lego_blocks/units/mountedDocumentsBlock'
import { deleteOpenFilesBlock, tellFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import type { UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'

const docs = (...paths: string[]): MountedDocumentBlock[] => paths.map(path => ({ path, initialMode: 'view' }))
const paths = (list: MountedDocumentBlock[]) => list.map(document => document.path)

describe('the notes kept loaded', () => {
  it('are the last three opened; one opened again keeps its place and its mode', () => {
    const three = docs('a.md', 'b.md', 'c.md')
    expect(mountDocumentBlock(three, 'a.md', 'edit')).toBe(three)
    expect(mountDocumentBlock(three, 'd.md', 'edit')).toEqual([...docs('b.md', 'c.md'), { path: 'd.md', initialMode: 'edit' }])
  })

  it('follow a move of the file or of a folder above it, and never stand twice', () => {
    expect(paths(moveMountedDocumentsBlock(docs('in/a.md', 'inside.md'), 'in', 'out'))).toEqual(['out/a.md', 'inside.md'])
    expect(paths(moveMountedDocumentsBlock(docs('a.md', 'b.md'), 'a.md', 'b.md'))).toEqual(['b.md'])
    const none = docs('a.md')
    expect(moveMountedDocumentsBlock(none, 'x', 'y')).toBe(none)
  })

  it('go with the file or folder that is deleted, and nothing beside it', () => {
    expect(paths(unmountDocumentsBlock(docs('in/a.md', 'inside.md'), 'in'))).toEqual(['inside.md'])
    const none = docs('a.md')
    expect(unmountDocumentsBlock(none, 'x')).toBe(none)
  })
})

describe('the document stage', () => {
  afterEach(cleanup)
  const open = (address: string, routeOverride?: string) => {
    const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>
    const { result } = renderHook(() => ({ stage: useDocumentStageBlock({ onPhone: false, routeOverride }), location: useLocation() }), { wrapper })
    return {
      stage: () => result.current.stage,
      address: () => decodeURIComponent(result.current.location.pathname + result.current.location.search),
    }
  }

  it('shows what the address names, and writes what is opened into it', () => {
    const { stage, address } = open('/thinking-space?file=a.md&keep=1')
    expect(stage().file).toBe('a.md')
    act(() => stage().openFile('in/b.md', 'edit'))
    expect(address()).toBe('/thinking-space?file=in/b.md&keep=1')
    expect(stage().documents).toEqual([...docs('a.md'), { path: 'in/b.md', initialMode: 'edit' }])
  })

  it('shows one thing at a time, and a notebook leaves no file loaded', () => {
    const { stage, address } = open('/thinking-space?file=a.md')
    act(() => stage().openNotebook('trip'))
    expect(stage()).toMatchObject({ file: null, notebook: 'trip', ruledNotebook: null, documents: [] })
    act(() => stage().openRuledNotebook('b.md'))
    expect(address()).toBe('/thinking-space?ruledNotebook=b.md')
    act(() => stage().closeAll())
    expect(address()).toBe('/thinking-space')
    expect(stage()).toMatchObject({ file: null, notebook: null, ruledNotebook: null })
  })

  it('follows a move of the open note and closes with its folder', async () => {
    const { stage, address } = open('/thinking-space?file=in/a.md')
    act(() => tellFileMovedBlock('in', 'out'))
    expect(address()).toBe('/thinking-space?file=out/a.md')
    expect(paths(stage().documents)).toEqual(['out/a.md'])
    await act(() => deleteOpenFilesBlock('out', async () => undefined))
    expect(stage()).toMatchObject({ file: null, documents: [] })
    expect(address()).toBe('/thinking-space')
  })

  it('behind another tab, follows too and leaves the address of that one alone', () => {
    const { stage, address } = open('/thinking-space?file=b.md', '/thinking-space?file=in/a.md')
    act(() => tellFileMovedBlock('in/a.md', 'in/c.md'))
    expect(stage().file).toBe('in/c.md')
    expect(paths(stage().documents)).toEqual(['in/c.md'])
    expect(address()).toBe('/thinking-space?file=b.md')
  })

  it('behind another tab, closes with its file and leaves the address of that one alone', async () => {
    const { stage, address } = open('/thinking-space?file=b.md', '/thinking-space?file=in/a.md')
    await act(() => deleteOpenFilesBlock('in/a.md', async () => undefined))
    expect(stage()).toMatchObject({ file: null, documents: [] })
    expect(address()).toBe('/thinking-space?file=b.md')
  })

  it('goes on editing what was edited', () => {
    const { stage } = open('/thinking-space?file=in/a.md')
    act(() => tellFileMovedBlock('in', 'out', ['in/a.md']))
    expect(stage().documents).toEqual([{ path: 'out/a.md', initialMode: 'edit' }])
    act(() => stage().openFile('out/a.md', 'edit'))
    expect(stage().documents).toEqual([{ path: 'out/a.md', initialMode: 'edit' }])
  })

  it('stays with the note opened after the one that moved', () => {
    const { stage } = open('/thinking-space?file=a.md')
    act(() => stage().openFile('b.md'))
    act(() => tellFileMovedBlock('a.md', 'c.md'))
    expect(stage().file).toBe('b.md')
    expect(paths(stage().documents)).toEqual(['c.md', 'b.md'])
  })

  it('sends the old addresses of the Feed to its page', () => {
    expect(open('/thinking-space?feeds=1').address()).not.toContain('/thinking-space')
  })
})

describe('the width of the explorer', () => {
  const layout = (surface: string, mode: string, width: number) => ({ surface, mode, viewport: { width } }) as UILayoutState
  it('has a least width, and on the iPhone leaves a strip of the page', () => {
    const desktop = layout('web', 'desktop', 1400)
    expect([NaN, 100, 900].map(value => clampExplorerWidthBlock(value, desktop))).toEqual([320, 220, 900])
    const phone = layout('capacitor-ios', 'phone', 390)
    expect([NaN, 100, 900].map(value => clampExplorerWidthBlock(value, phone))).toEqual([354, 300, 354])
  })
})
