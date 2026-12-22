import { createElement, useEffect, useState } from 'react'
import { isFrontTabBlock, PRIMARY_NAV_ITEMS } from '@/components/lego_blocks/units/appShellPartsBlock'
import { personalTabRouteBlock, type PersonalTabManifestBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { useNamedPersonalTabsBlock } from '@/components/lego_blocks/hooks/shared/usePersonalTabNamesBlock'
import type { NativePersonalTabBridgeItem } from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

// The personal tabs as the iPhone's and iPad's native rail wants them. The native side cannot draw
// a tab's icon component, so each is drawn once here and sent as a small picture that it tints.

const ICON_PX = 84 // the row shows it at 21 points, on a 3x screen, with a little to spare

async function iconPng(tab: PersonalTabManifestBlock): Promise<string | undefined> {
  if (!tab.icon) return undefined
  const [{ createRoot }, { flushSync }] = await Promise.all([import('react-dom/client'), import('react-dom')])
  const holder = document.createElement('div')
  const root = createRoot(holder)
  try {
    flushSync(() => root.render(createElement(tab.icon!, { className: '' })))
    const svg = holder.querySelector('svg')
    if (!svg) return undefined
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    svg.setAttribute('width', String(ICON_PX))
    svg.setAttribute('height', String(ICON_PX))
    svg.setAttribute('color', '#000')
    const image = new Image()
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = ICON_PX
    canvas.height = ICON_PX
    canvas.getContext('2d')?.drawImage(image, 0, 0, ICON_PX, ICON_PX)
    return canvas.toDataURL('image/png').split(',')[1] || undefined
  } finally {
    root.unmount()
  }
}

/** Every personal tab for the native rail, or undefined until their icons are drawn (the native side shows its last list meanwhile). */
export function useNativePersonalTabsBlock(enabled: boolean): NativePersonalTabBridgeItem[] | undefined {
  const named = useNamedPersonalTabsBlock()
  const [tabs, setTabs] = useState<NativePersonalTabBridgeItem[]>()
  useEffect(() => {
    if (!enabled) return
    let live = true
    const shown = named.filter(tab => PRIMARY_NAV_ITEMS.some(item => item.to === personalTabRouteBlock(tab.id)))
    void Promise.all(shown.map(async (tab): Promise<NativePersonalTabBridgeItem> => ({
      id: personalTabRouteBlock(tab.id),
      label: tab.label,
      front: isFrontTabBlock(tab),
      ...(tab.iconText ? { iconText: tab.iconText } : { iconPng: await iconPng(tab).catch(() => undefined) }),
    }))).then((list) => { if (live) setTabs(list) })
    return () => { live = false }
  }, [enabled, named])
  return tabs
}
