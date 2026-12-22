import { Megaphone } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit'

// EXAMPLE: for anyone who makes something other people use. See docs/personal-tabs/EXAMPLES.md.
export default definePersonalTabBlock({
  id: 'example-asked-for',
  label: 'Asked for',
  icon: Megaphone,
  description: 'Everyone who asked for something, in their own words, and whom to tell the day it ships.',
  load: () => import('./AskedForTabOrch'),
  settings: () => import('./AskedForSettingsOrch'),
  accounts: () => import('./AskedForAccountsOrch'),
  sync: () => import('./askedSyncOrch'),
  order: 901,
  example: {
    who: 'For a founder with customers. It remembers who asked for what, in their own words, and tells you whom to write to on the day you ship it.',
    folder: 'Example-tabs/Asked for',
    files: () => import('./exampleFilesBlock'),
  },
  dataFolders: [{ path: 'Example-tabs/Asked for', indexed: false }],
})
