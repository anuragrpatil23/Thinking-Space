import plugin from 'tailwindcss/plugin'

/* Focus rings only while someone moves around with the keyboard, not at any
   key press (keyboardNavBlock.ts). Text fields always show theirs. `:where`
   adds no specificity, so overrides keep working. */
const KEYS = ':where(:root[data-keyboard-nav])'
const TEXT_FIELD = ':where(input, textarea, select, [contenteditable])'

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
        ring: "hsl(var(--ring))",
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
          DEFAULT: "hsl(var(--destructive) / <alpha-value>)",
          foreground: "hsl(var(--destructive-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success) / <alpha-value>)",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning) / <alpha-value>)",
          foreground: "hsl(var(--warning-foreground))",
        },
        info: {
          DEFAULT: "hsl(var(--info) / <alpha-value>)",
          foreground: "hsl(var(--info-foreground))",
        },
      },
      /* The type scale (docs/contracts/UI-STYLES.md). Steps are the pixel
         sizes the app used most, so moving text-[11px] to text-caption keeps
         the look. Size only: line height stays as each place sets it. */
      fontSize: {
        micro: "10px",
        caption: "11px",
        label: "12px",
        body: "13px",
        title: "15px",
        heading: "20px",
      },
      boxShadow: {
        hairline: "var(--shadow-hairline)",
        edge: "var(--shadow-edge)",
        float: "var(--shadow-float)",
        modal: "var(--shadow-modal)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [
    plugin(({ addVariant }) => {
      addVariant('focus-visible', [`${KEYS} &:focus-visible`, `&${TEXT_FIELD}:focus-visible`])
      addVariant('group-focus-visible', `${KEYS} :merge(.group):focus-visible &`)
    }),
  ],
}
