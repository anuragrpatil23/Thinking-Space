import { type ClassValue, clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// tailwind-merge only knows Tailwind's own names. Without this it reads the
// named font sizes (tailwind.config.js) as colours, and `cn('text-body
// text-muted-foreground')` silently drops the size. Keep this list in step
// with `theme.extend.fontSize` and `boxShadow` there (docs/contracts/UI-STYLES.md).
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["micro", "caption", "label", "body", "title", "heading"] }],
      shadow: [{ shadow: ["hairline", "edge", "float", "modal"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
