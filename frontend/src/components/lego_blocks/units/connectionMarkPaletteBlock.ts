// style-drift: palette
// The colours of each service's own mark in Settings ▸ Connections. A connection to a
// service is shown with that service's mark, in its own colours, so the eye can tell
// Claude from OpenAI from GitHub; the named colours are the app's, not theirs.

export const CONNECTION_MARK_PALETTE_BLOCK = {
  server: { tile: '#5b6475', ink: '#ffffff' },
  claude: { tile: '#f4ece4', ink: '#d97757' },
  claudeCode: { tile: '#262624', ink: '#d97757' },
  openai: { tile: '#0d0d0d', ink: '#ffffff' },
  azure: { tile: '#0078d4', ink: '#ffffff' },
  github: { tile: '#1f2328', ink: '#ffffff' },
  google: { tile: '#ffffff', red: '#ea4335', blue: '#4285f4', yellow: '#fbbc05', green: '#34a853' },
} as const
