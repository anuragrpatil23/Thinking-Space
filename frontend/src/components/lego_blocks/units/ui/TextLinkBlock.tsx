import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Words that lead somewhere, looking like the words around them: a name in a
 * sentence, a list or a grid that opens its page. The size, weight and colour
 * are those of its place; the pointer underlines it. `marked` keeps the line
 * under it always, for words nothing else says can be pressed ("Copy it that
 * way" at the end of a sentence).
 *
 * Not for an action beside other actions (Button), nor for a link in the
 * link colour that stands alone (Button with variant="link").
 */
export function TextLinkBlock({ onClick, marked = false, className, children, ...rest }: {
  onClick: () => void
  marked?: boolean
  children: ReactNode
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'children' | 'type'>) {
  return (
    <button
      type="button"
      {...rest}
      onClick={onClick}
      className={cn('ltm-touch-reach max-w-full rounded text-left underline-offset-2 active:opacity-70', marked ? 'underline decoration-current/40 hover:decoration-current' : 'hover:underline', className)}
    >
      {children}
    </button>
  )
}
