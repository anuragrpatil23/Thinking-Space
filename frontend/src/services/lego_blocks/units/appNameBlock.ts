/** What the app is built on, whatever this copy is called. */
export const PLATFORM_NAME_BLOCK = 'Thinking Space'

/** The files' place, in the rail, its tab, the drawer and over the page itself. Not the app's own name: that said two things. */
export const FILES_PLACE_NAME_BLOCK = 'Explorer'

/** What a button that leads from an open file to its place in the list says. */
export const OPEN_IN_FILES_BLOCK = `Open in ${FILES_PLACE_NAME_BLOCK}`

/** What a copy with its own name says it is. */
export const BUILT_ON_BLOCK = `built on ${PLATFORM_NAME_BLOCK} platform`

/** This copy's name: "Thinking Space" unless the person gave it one of its own (docs/reference/APP-IDENTITY.md). */
export const APP_NAME_BLOCK: string = import.meta.env.VITE_APP_NAME || PLATFORM_NAME_BLOCK

/** The person's own icon for this copy, or null for the tree. */
export const APP_ICON_URL_BLOCK: string | null = import.meta.env.VITE_APP_ICON
  ? `${import.meta.env.BASE_URL}${import.meta.env.VITE_APP_ICON}`
  : null
