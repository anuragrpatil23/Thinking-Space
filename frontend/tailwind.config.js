import plugin from 'tailwindcss/plugin'

/* Focus rings only while someone moves around with the keyboard, not at any
   key press (keyboardNavBlock.ts). Text fields always show theirs. `:where`
   adds no specificity, so overrides keep working. */
const KEYS = ':where(:root[data-keyboard-nav])'
const TEXT_FIELD = ':where(input, textarea, select, [contenteditable])'

/* A tone's four steps (themes/tones.css): bg-info-vivid, text-tone-violet, ... */
const tone = (name) => ({
  DEFAULT: `hsl(var(--${name}) / <alpha-value>)`,
  strong: `hsl(var(--${name}-strong) / <alpha-value>)`,
  vivid: `hsl(var(--${name}-vivid) / <alpha-value>)`,
  solid: `hsl(var(--${name}-solid) / <alpha-value>)`,
})
const colour = (name) => `hsl(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          'Inter',
          'system-ui',
          'sans-serif',
        ],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "color-mix(in srgb, var(--accent-line) calc(<alpha-value> * 100%), transparent)",
        "control-on": colour("control-on"),
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        destructive: {
          ...tone('destructive'),
          foreground: "hsl(var(--destructive-foreground))",
        },
        success: {
          ...tone('success'),
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          ...tone('warning'),
          foreground: "hsl(var(--warning-foreground))",
        },
        info: tone('info'),
        /* A link is the info tone by another name: text-link. */
        link: colour('info'),
        /* Categories (a project, a tag, a chart series): the hue says which, not how it went. */
        tone: {
          blue: tone('tone-blue'),
          indigo: tone('tone-indigo'),
          violet: tone('tone-violet'),
          fuchsia: tone('tone-fuchsia'),
          rose: tone('tone-rose'),
          orange: tone('tone-orange'),
          lime: tone('tone-lime'),
          teal: tone('tone-teal'),
          cyan: tone('tone-cyan'),
          brown: tone('tone-brown'),
          slate: tone('tone-slate'),
        },
        /* What is selected: units/ui/selectedStyleBlock.ts. */
        picked: colour('picked'),
        selected: { 'accent-icon': 'var(--selected-accent-icon)', 'accent-solid': 'var(--selected-accent-solid)', 'accent-digit': 'var(--selected-accent-digit)', 'accent-over': 'var(--done-over)', 'accent-press': 'var(--done-press)' },
        sheet: colour('sheet'),
        paper: colour('paper'),
        popover: colour('popover'),
        ground: colour('ground'),
        band: colour('band'),
        raised: colour('raised'),
        /* A button, a field, a resting chip: over is the pointer on it, press the finger. */
        control: {
          DEFAULT: colour('control'),
          over: 'color-mix(in srgb, hsl(var(--foreground)) 6%, hsl(var(--control)))',
          press: 'color-mix(in srgb, hsl(var(--foreground)) 12%, hsl(var(--control)))',
        },
        /* The main button and the one that deletes (themes/buttons.css): the theme's own colour, a little softer. */
        main: {
          DEFAULT: 'color-mix(in srgb, hsl(var(--primary-foreground)) var(--main-soft), hsl(var(--primary)))',
          over: 'color-mix(in srgb, var(--main-toward) calc(var(--main-soft) + 8%), hsl(var(--primary)))',
          press: 'color-mix(in srgb, black var(--main-sink), hsl(var(--primary)))',
        },
        remove: {
          DEFAULT: colour('remove'),
          over: 'color-mix(in srgb, black 9%, hsl(var(--remove)))',
          press: 'color-mix(in srgb, black 20%, hsl(var(--remove)))',
        },
        tile: colour('tile'),
        glass: colour('glass'),
        ink: { DEFAULT: colour('ink'), foreground: colour('ink-foreground') },
      },
      /* The type scale (docs/contracts/UI-STYLES.md). Steps are the pixel
         sizes the app used most, so moving text-[11px] to text-caption keeps
         the look. Size only: line height stays as each place sets it. */
      fontSize: {
        /* Older names of micro, kept for tabs that use them. */
        mini: "10px",
        nano: "10px",
        micro: "var(--type-micro, 10px)",
        /* The iPhone raises these three to 13px (themes/touch.css). All that follow grow with the
           system's text size there and on the iPad (themes/text-size.css). */
        caption: "var(--type-caption, 11px)",
        label: "var(--type-label, 12px)",
        xs: ["var(--type-xs, 0.75rem)", { lineHeight: "calc(1rem * var(--grow-line, 1))" }],
        body: "var(--type-body, 13px)",
        reading: "var(--type-reading, 14px)",
        title: "var(--type-title, 15px)",
        lead: "var(--type-lead, 16px)",
        section: "var(--type-section, 17px)",
        heading: "var(--type-heading, 20px)",
        page: "var(--type-page, 24px)",
        display: "var(--type-display, 26px)",
        hero: "var(--type-hero, 40px)",
      },
      lineHeight: Object.fromEntries([3, 4, 5, 6, 7, 8].map((step) => [step, `calc(${step / 4}rem * var(--grow-line, 1))`])),
      boxShadow: {
        hairline: "var(--shadow-hairline)",
        "press-filled": "var(--shadow-press-filled)",
        "press-edge": "var(--shadow-press-edge)",
        "press-down": "var(--shadow-press-down)",
        "press-off": "var(--shadow-press-off)",
        "press-edge-down": "var(--shadow-press-edge-down)",
        "card-over": "var(--shadow-card-over)",
        edge: "var(--shadow-edge)",
        float: "var(--shadow-float)",
        modal: "var(--shadow-modal)",
        lift: "var(--shadow-lift)",
        page: "var(--shadow-page)",
        knob: "var(--shadow-knob)",
        swatch: "var(--shadow-swatch)",
        "inset-top": "var(--shadow-inset-top)",
        "inset-both": "var(--shadow-inset-both)",
        menu: "var(--shadow-menu)",
        halo: "var(--shadow-halo)",
        book: "var(--shadow-book)",
        picked: "var(--shadow-picked)",
        "picked-row": "var(--shadow-picked-row)",
        "drop-before": "var(--shadow-drop-before)",
        "drop-after": "var(--shadow-drop-after)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        /* By what a thing is (docs/contracts/UI-STYLES.md): what lies inside has the smaller corner. */
        /* Round means it can be pressed: a button, a chip. */
        press: "9999px",
        control: "calc(var(--radius) - 2px)",
        panel: "calc(var(--radius) + 2px)",
        dialog: "calc(var(--radius) + 6px)",
        /* A label, which only says something. */
        label: "6px",
        /* A tab in a strip (ViewTabsBlock): it shows where you are. */
        tab: "6px",
      },
    },
  },
  plugins: [
    plugin(({ addVariant }) => {
      addVariant('focus-visible', [`${KEYS} &:focus-visible`, `&${TEXT_FIELD}:focus-visible`])
      addVariant('large-text', ':where(html:is([data-ltm-text="large"], [data-ltm-text="largest"])) &')
      addVariant('largest-text', ':where(html[data-ltm-text="largest"]) &')
      addVariant('group-focus-visible', `${KEYS} :merge(.group):focus-visible &`)
    }),
  ],
}
