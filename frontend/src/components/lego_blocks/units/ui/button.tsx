import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority"
import { Check } from "lucide-react"
import { useLateBlock } from "@/components/lego_blocks/hooks/shared/useLateBlock"
import { SpinnerBlock } from "@/components/lego_blocks/units/ui/SpinnerBlock"
import { cn } from "@/lib/utils"

/** What every button shares, whatever it looks like: one corner (round: it can be pressed), one weight, one press.
 *  The keyboard's ring is the app's own (themes/focus.css). */
export const BUTTON_FEEL_CLASS_BLOCK =
  "relative inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-press font-medium transition-[color,background-color,box-shadow,opacity,transform] duration-100 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:active:scale-100 aria-[busy=true]:active:scale-100 [&_svg]:shrink-0"

/** Off: no fill, faint words, a faint edge. */
const DISABLED = "disabled:bg-transparent disabled:text-muted-foreground/70 disabled:shadow-press-off"

const buttonVariants = cva(BUTTON_FEEL_CLASS_BLOCK, {
  variants: {
    look: {
      default: `bg-main text-primary-foreground shadow-press-filled hover:bg-main-over active:bg-main-press active:shadow-press-down aria-[busy=true]:bg-main-press aria-[busy=true]:shadow-press-down ${DISABLED}`,
      outline: `bg-control text-foreground shadow-press-edge hover:bg-control-over active:bg-control-press active:shadow-press-edge-down aria-[busy=true]:bg-control-press aria-[busy=true]:shadow-press-edge-down ${DISABLED}`,
      accent: `bg-selected-accent-solid text-selected-accent-digit shadow-press-filled hover:bg-selected-accent-over active:bg-selected-accent-press active:shadow-press-down aria-[busy=true]:bg-selected-accent-press aria-[busy=true]:shadow-press-down ${DISABLED}`,
      link: "ltm-leads ltm-touch-reach rounded text-link underline-offset-2 hover:underline active:scale-100 active:opacity-70 disabled:text-muted-foreground/70 disabled:no-underline",
      icon: "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/[0.12] disabled:bg-transparent disabled:text-muted-foreground/60",
    },
    // The heights of the fields (ControlsBlock), so a button and a field in one row are level. For a finger, md, lg and
    // every icon grow to 44pt; sm keeps its look and takes touches 44pt tall. Not `ltm-touch-target`: it is 36px on the Mac too.
    size: {
      sm: "ltm-touch-reach h-7 gap-1 px-3 text-label [&_svg]:h-3.5 [&_svg]:w-3.5",
      md: "h-8 gap-1.5 px-[15px] text-body [&_svg]:h-4 [&_svg]:w-4 [@media(pointer:coarse)]:min-h-11",
      lg: "h-9 gap-1.5 px-[18px] text-body [&_svg]:h-4 [&_svg]:w-4 [@media(pointer:coarse)]:min-h-11",
    },
    square: { true: "px-0 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11", false: "" },
    destructive: { true: "", false: "" },
    on: { true: "", false: "" },
  },
  compoundVariants: [
    // An icon carries its own air, so its side gets 3px less and the whole looks centred.
    { size: "sm", square: false, className: "[&:has(>svg:first-child,>span>span:first-child>svg:first-child)]:pl-[9px] [&:has(>svg:last-child,>span>span:first-child>svg:last-child)]:pr-[9px]" },
    { size: "md", square: false, className: "[&:has(>svg:first-child,>span>span:first-child>svg:first-child)]:pl-3 [&:has(>svg:last-child,>span>span:first-child>svg:last-child)]:pr-3" },
    { size: "lg", square: false, className: "[&:has(>svg:first-child,>span>span:first-child>svg:first-child)]:pl-[15px] [&:has(>svg:last-child,>span>span:first-child>svg:last-child)]:pr-[15px]" },
    { square: true, size: "sm", className: "w-7" },
    { square: true, size: "md", className: "w-8" },
    { square: true, size: "lg", className: "w-9" },
    { look: "link", className: "h-auto gap-1 p-0 [@media(pointer:coarse)]:min-h-0 [&:has(>svg:first-child,>span>span:first-child>svg:first-child)]:pl-0 [&:has(>svg:last-child,>span>span:first-child>svg:last-child)]:pr-0" },
    { destructive: true, look: "default", className: "bg-remove text-white hover:bg-remove-over active:bg-remove-press aria-[busy=true]:bg-remove-press" },
    // Pressed it goes no darker than under the pointer: red words would not read (Ink).
    { destructive: true, look: "outline", className: "text-destructive-strong active:bg-control-over aria-[busy=true]:bg-control-over" },
    { destructive: true, look: "link", className: "text-destructive-strong" },
    { destructive: true, look: "icon", className: "hover:text-destructive-strong" },
    { on: true, look: ["outline", "icon"], className: "ltm-on shadow-none active:shadow-none" },
  ],
})

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean
  /**
   * default: filled, the one main thing of a view. outline: every other button with words, Cancel too.
   * accent: filled with the person's own colour, only for the one that ends a mode in a bar (Done). Never in a dialog.
   * link: words that only lead somewhere. A button with words always has an edge or a fill; only an icon may be bare.
   */
  variant?: "default" | "outline" | "accent" | "link"
  /** 28, 32 (the usual one) or 36px, the height of a form's fields. */
  size?: "sm" | "md" | "lg"
  /** Only an icon, bare until it is touched unless a `variant` is given. It needs an `aria-label`: use IconButtonBlock, which has a tooltip too. */
  square?: boolean
  /** It takes something away. Filled red for the last step in a dialog (`default`), red words with an edge anywhere else (`outline`). */
  destructive?: boolean
  /** A toggle: whether it is on. Leave it out for a button that is not one. */
  on?: boolean
  /**
   * At work on what it was pressed for: held down at once, and it cannot be pressed again. After a moment a spinner stands
   * in place of its icon (of its words, when it has no icon), at the same width. It keeps the focus.
   */
  busy?: boolean
  /** The words while it is busy ("Starting…"), where they say more than the spinner. Pass it always: the button is laid out for both. */
  busyLabel?: string
  /** It worked: the word to show for a moment with a tick ("Copied"), or null. Pass it always, so the button is laid out for both. */
  done?: string | null
}

const LAYER = "col-start-1 row-start-1 inline-flex items-center justify-center gap-[inherit] transition-opacity duration-100 motion-reduce:transition-none"

/** What stands in the button, and over it what it says while it works and once it is done. */
function LayersBlock({ busy, busyLabel, done, spinner, square, children }: { busy: boolean; busyLabel?: string; done?: string | null; spinner: string; square: boolean; children: React.ReactNode }) {
  const late = useLateBlock(busy)
  const parts = React.Children.toArray(children)
  // Its words stay, and only the icon gives way. The icon keeps its place, so nothing moves.
  const hasIcon = parts.length > 1 && React.isValidElement(parts[0]) && typeof parts[0].type !== "string" && parts[0].type !== React.Fragment
  const inIcon = late && !busyLabel && hasIcon
  const isDone = Boolean(done) && !busy
  return (
    <span className="inline-grid gap-[inherit]">
      <span className={cn(LAYER, inIcon ? "[&>:first-child]:opacity-0" : (late || isDone) && "opacity-0")}>{children}</span>
      {/* There from the start, unseen, so its words are part of the width. */}
      {busyLabel ? <span aria-hidden className={cn(LAYER, !late && "opacity-0")}>{late ? <SpinnerBlock className={spinner} /> : <span className={spinner} />}{busyLabel}</span>
        : late && <span aria-hidden className={cn(LAYER, inIcon && "justify-self-start")}><SpinnerBlock className={spinner} /></span>}
      {isDone && <span aria-hidden className={LAYER}><Check />{!square && done}</span>}
      <span role="status" className="sr-only">{late ? busyLabel ?? "Working" : busy ? "" : done}</span>
    </span>
  )
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size = "md", square = false, destructive = false, on, busy, busyLabel, done, asChild = false, children, onClick, ...props }, ref) => {
    const look = variant ?? (square ? "icon" : "default")
    const shared = {
      ref,
      className: cn(buttonVariants({ look, size, square, destructive, on: on ?? false }), className),
      "aria-pressed": on,
      ...props,
    }
    if (asChild) return <Slot {...shared} onClick={onClick}>{children}</Slot>
    // Only a button that can be busy or done has its words in layers: one place in the grid, so the spinner moves nothing.
    const layered = busy !== undefined || busyLabel !== undefined || done !== undefined
    return (
      <button
        {...shared}
        aria-busy={busy || undefined}
        aria-disabled={busy || props["aria-disabled"]}
        onClick={busy ? (event) => { event.preventDefault(); event.stopPropagation() } : onClick}
      >
        {!layered ? children : <LayersBlock busy={busy ?? false} busyLabel={busyLabel} done={done} spinner={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} square={square}>{children}</LayersBlock>}
      </button>
    )
  }
)
Button.displayName = "Button"

export { Button }
