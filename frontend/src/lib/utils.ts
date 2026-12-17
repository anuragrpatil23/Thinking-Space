import { type ClassValue, clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// tailwind-merge only knows Tailwind's own names. Without this it reads the
// named font sizes (tailwind.config.js) as colours, and `cn('text-body
// text-muted-foreground')` silently drops the size. Keep this list in step
// with `theme.extend.fontSize` and `boxShadow` there (docs/contracts/UI-STYLES.md).
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["mini", "nano", "micro", "caption", "label", "body", "reading", "title", "lead", "section", "heading", "page", "display", "hero"] }],
      shadow: [{ shadow: ["hairline", "edge", "float", "modal", "lift", "page", "knob", "swatch", "inset-top", "inset-both", "menu", "halo", "book", "drop-before", "drop-after", "mark-row", "mark-foot", "mark-file"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
