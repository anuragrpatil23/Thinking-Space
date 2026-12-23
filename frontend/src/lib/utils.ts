import { type ClassValue, clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// tailwind-merge only knows Tailwind's own names. Without this it reads the
// named font sizes (tailwind.config.js) as colours, and `cn('text-body
// text-muted-foreground')` silently drops the size. Keep this list in step
// with `theme.extend.fontSize`, `borderRadius` and `boxShadow` there (docs/contracts/UI-STYLES.md).
const twMerge = extendTailwindMerge({
  extend: {
    theme: { borderRadius: ["control", "panel", "dialog", "press", "label", "tab"] },
    classGroups: {
      "font-size": [{ text: ["mini", "nano", "micro", "caption", "label", "body", "reading", "title", "lead", "section", "heading", "page", "display", "hero"] }],
      shadow: [{ shadow: ["press-filled", "press-edge", "press-down", "press-off", "press-edge-down", "hairline", "card-over", "card-picked", "edge", "float", "modal", "lift", "page", "knob", "swatch", "inset-top", "inset-both", "menu", "halo", "book", "drop-before", "drop-after", "picked", "picked-row"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
