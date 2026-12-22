/** What the app is built on, whatever this copy is called. */
export const PLATFORM_NAME_BLOCK = 'Thinking Space'

/** This copy's name: "Thinking Space" unless the person gave it one of its own (docs/reference/APP-IDENTITY.md). */
export const APP_NAME_BLOCK: string = import.meta.env.VITE_APP_NAME || PLATFORM_NAME_BLOCK

/** The person's own icon for this copy, or null for the tree. */
export const APP_ICON_URL_BLOCK: string | null = import.meta.env.VITE_APP_ICON
  ? `${import.meta.env.BASE_URL}${import.meta.env.VITE_APP_ICON}`
  : null
