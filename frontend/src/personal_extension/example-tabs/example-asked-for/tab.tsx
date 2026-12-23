import { Megaphone } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit/UIKit'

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
    uses: [
      { what: "Your mail", how: "It reads the mail you choose, such as one Gmail label, to find who asked for what. It only reads: replies are yours to send." },
      { what: "GitHub", how: "New issues come in as requests, and a release that names an issue marks that request as shipped." },
      { what: "An AI, when you ask", how: "On the day something ships, an AI can draft a reply to each person who asked. You change it, copy it and send it yourself." },
      { what: "Its own settings and sign-ins", how: "A tab can have a settings page and accounts of its own, kept apart from the rest of the app." },
    ],
    folder: 'Example-tabs/Asked for',
    files: () => import('./exampleFilesBlock'),
  },
  dataFolders: [{ path: 'Example-tabs/Asked for', indexed: false }],
})
