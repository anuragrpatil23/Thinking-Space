import { useEffect, useState } from 'react'

/** `rgb(r, g, b)` → `#rrggbb`; anything else (a colour with transparency, an unset variable) → undefined. */
export function rgbToHexColorBlock(rgb: string): string | undefined {
  const match = /^rgb\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\s*\)$/.exec(rgb.trim())
  if (!match) return undefined
  return `#${match.slice(1, 4).map(part => Math.min(255, Number(part)).toString(16).padStart(2, '0')).join('')}`
}

function readThemeSurfaceColor(): string | undefined {
  if (typeof document === 'undefined' || !document.body) return undefined
  const probe = document.createElement('span')
  probe.style.cssText = 'position:absolute;visibility:hidden;color:hsl(var(--background))'
  document.body.appendChild(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return rgbToHexColorBlock(color)
}

/**
 * The theme's page colour as `#rrggbb`, kept current through every theme and colour-mode change
 * (uiThemeOrch writes them as attributes and classes on <html> and <body>, so an attribute
 * observer sees each one; no timer). The native top veil paints it as its base: a native blur
 * cannot read the web page beneath it (IOS-NATIVE-CHROME.md), so without it the veil showed its
 * own grey, a light strip over dark pages.
 */
export function useThemeSurfaceColorBlock(enabled: boolean): string | undefined {
  const [color, setColor] = useState<string | undefined>(() => (enabled ? readThemeSurfaceColor() : undefined))
  useEffect(() => {
    if (!enabled || typeof MutationObserver === 'undefined') return
    const update = () => setColor(readThemeSurfaceColor())
    update()
    const observer = new MutationObserver(update)
    const options = { attributes: true, attributeFilter: ['class', 'style', 'data-ltm-theme', 'data-ltm-color-mode'] }
    observer.observe(document.documentElement, options)
    if (document.body) observer.observe(document.body, options)
    return () => observer.disconnect()
  }, [enabled])
  return color
}
