import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { Check } from "lucide-react"
import { SpinnerBlock } from "@/components/lego_blocks/units/ui/SpinnerBlock"
import { cn } from "@/lib/utils"

/** What every button shares, whatever it looks like: one corner, one weight, one press. The keyboard's ring is the app's own (themes/focus.css). */
export const BUTTON_FEEL_CLASS_BLOCK =
  "relative inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-control font-medium transition-[color,background-color,border-color,opacity,transform,filter] duration-100 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:active:scale-100 aria-[busy=true]:active:scale-100 [&_svg]:shrink-0"

const buttonVariants = cva(BUTTON_FEEL_CLASS_BLOCK, {
  variants: {
    /** default: the one main thing. outline: an ordinary one. ghost: a quiet one, in a bar or beside others. link: words in a line of text. */
    variant: {
      default: "bg-primary text-primary-foreground hover:bg-primary/85 active:bg-primary/75 disabled:bg-muted/50 disabled:text-muted-foreground",
      outline: "border border-input bg-card text-foreground shadow-sm hover:bg-foreground/[0.06] active:bg-foreground/[0.12] disabled:bg-muted/50 disabled:text-muted-foreground disabled:shadow-none",
      ghost: "text-foreground hover:bg-foreground/[0.06] active:bg-foreground/[0.12] disabled:bg-transparent disabled:text-muted-foreground",
      link: "rounded text-link underline-offset-2 hover:underline active:opacity-70 active:scale-100 disabled:text-muted-foreground disabled:no-underline",
    },
    /** The heights of the fields (ControlsBlock), so a button and a field in one row are level. For a finger, md, lg and
     *  every icon grow to 44pt; sm keeps its look and takes touches 44pt tall. Not `ltm-touch-target`: it is 36px on the Mac too. */
    size: {
      sm: "ltm-touch-reach h-7 gap-1 px-2.5 text-label [&_svg]:h-3.5 [&_svg]:w-3.5",
      md: "[@media(pointer:coarse)]:min-h-11 h-8 gap-1.5 px-3 text-body [&_svg]:h-4 [&_svg]:w-4",
      lg: "[@media(pointer:coarse)]:min-h-11 h-9 gap-1.5 px-4 text-body [&_svg]:h-4 [&_svg]:w-4",
    },
    /** Only an icon: a square of the size's height. */
    square: { true: "px-0 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11", false: "" },
    /** It takes something away: red. Out of use it is grey like any other. Filled for the last step in a dialog, red words anywhere else. */
    destructive: { true: "", false: "" },
    /** A toggle that is on: the accent's tint, as on a filter chip. */
    on: { true: "", false: "" },
  },
  compoundVariants: [
    // An icon carries its own air at the side, so its side gets 2px less and the whole looks centred.
    { size: "sm", square: false, className: "[&:has(>svg:first-child,>span>span:first-child>svg:first-child)]:pl-2 [&:has(>svg:last-child,>span>span:first-child>svg:last-child)]:pr-2" },
    { size: ["md", "lg"], square: false, className: "[&:has(>svg:first-child,>span>span:first-child>svg:first-child)]:pl-2.5 [&:has(>svg:last-child,>span>span:first-child>svg:last-child)]:pr-2.5" },
    { square: true, size: "sm", className: "w-7" },
    { square: true, size: "md", className: "w-8" },
    { square: true, size: "lg", className: "w-9" },
    { square: true, variant: "ghost", on: false, className: "text-muted-foreground hover:text-foreground disabled:text-muted-foreground/60" },
    { variant: "link", className: "ltm-touch-reach h-auto [@media(pointer:coarse)]:min-h-0 gap-1 p-0 text-[length:inherit] [&:has(>svg:first-child,>span>span:first-child>svg:first-child)]:pl-0 [&:has(>svg:last-child,>span>span:first-child>svg:last-child)]:pr-0" },
    { destructive: true, variant: "default", className: "bg-destructive-solid text-white hover:bg-destructive-solid hover:brightness-90 active:bg-destructive-solid active:brightness-[0.8] disabled:brightness-100" },
    { destructive: true, variant: ["outline", "ghost"], className: "text-destructive-strong hover:bg-destructive-vivid/10 active:bg-destructive-vivid/20" },
    { destructive: true, variant: "link", className: "text-destructive-strong" },
    { on: true, variant: ["outline", "ghost"], className: "ltm-on" },
    { on: true, variant: "outline", className: "border-transparent shadow-none" },
  ],
  defaultVariants: { variant: "default", size: "md", square: false, destructive: false, on: false },
})

type ButtonLook = Omit<VariantProps<typeof buttonVariants>, "on" | "destructive" | "square">

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, ButtonLook {
  asChild?: boolean
  /** Only an icon: give it an `aria-label`. IconButtonBlock does both, with a tooltip. */
  square?: boolean
  destructive?: boolean
  /** A toggle: whether it is on. Leave it out for a button that is not one. */
  on?: boolean
  /** At work on what it was pressed for: a spinner in its place at the same width, and it cannot be pressed again. It keeps the focus. */
  busy?: boolean
  /** It worked: the word to show for a moment with a tick ("Copied"), or null. Pass it always, so the width allows for both. */
  done?: string | null
}

const LAYER = "col-start-1 row-start-1 inline-flex items-center justify-center gap-[inherit] transition-opacity duration-100 motion-reduce:transition-none"

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, square, destructive, on, busy, done, asChild = false, children, onClick, ...props }, ref) => {
    const look = cn(buttonVariants({ variant, size, square, destructive, on: on ?? false }), className)
    const shared = { ref, className: look, "aria-pressed": on, ...props }
    if (asChild) return <Slot {...shared} onClick={onClick}>{children}</Slot>
    // Only a button that can be busy or done has its words in layers: one place in the grid, so the width never moves.
    const layered = busy !== undefined || done !== undefined
    return (
      <button
        {...shared}
        aria-busy={busy || undefined}
        aria-disabled={busy || props["aria-disabled"]}
        onClick={busy ? (event) => { event.preventDefault(); event.stopPropagation() } : onClick}
      >
        {!layered ? children : (
          <span className="inline-grid gap-[inherit]">
            <span className={cn(LAYER, (busy || done) && "opacity-0")}>{children}</span>
            {busy && <span aria-hidden className={LAYER}><SpinnerBlock className={size === "sm" ? undefined : "h-4 w-4"} /></span>}
            {done && !busy && <span aria-hidden className={LAYER}><Check />{!square && done}</span>}
            <span role="status" className="sr-only">{busy ? "Working" : done}</span>
          </span>
        )}
      </button>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
