import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import type { Plugin } from 'vite'

interface AppIdentity { name: string; icon: string | null; personal: boolean }
const { buildIcons, readAppIdentity } = createRequire(import.meta.url)('./scripts/app-identity.cjs') as {
  readAppIdentity: (options?: { env?: Record<string, string | undefined> }) => AppIdentity
  buildIcons: (identity: AppIdentity) => { web: string } | null
}

const ICON_FILE = 'app-icon.png'
const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/**
 * This copy's own name and icon in the web bundle: the page's title, its small icon, and the two values
 * appNameBlock.ts reads. Nothing is changed when the copy has no app-identity.json, and never in the
 * public site's build (docs/reference/APP-IDENTITY.md).
 */
export function appIdentityPlugin({ off = false }: { off?: boolean } = {}): Plugin {
  const identity = readAppIdentity(off ? { env: { TS_APP_IDENTITY: 'off' } } : {})
  const icon = buildIcons(identity)?.web ?? null
  let base = '/'
  return {
    name: 'thinking-space-app-identity',
    config: () => ({
      define: {
        'import.meta.env.VITE_APP_NAME': JSON.stringify(identity.personal ? identity.name : ''),
        'import.meta.env.VITE_APP_ICON': JSON.stringify(icon ? ICON_FILE : ''),
      },
    }),
    configResolved(config) { base = config.base },
    configureServer(server) {
      if (!icon) return
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== `${base}${ICON_FILE}`) return next()
        response.setHeader('Content-Type', 'image/png')
        response.end(readFileSync(icon))
      })
    },
    generateBundle() {
      if (icon) this.emitFile({ type: 'asset', fileName: ICON_FILE, source: readFileSync(icon) })
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const named = identity.personal ? html.replace('<title>Thinking Space</title>', () => `<title>${escapeHtml(identity.name)}</title>`) : html
        return icon ? named.replace(/href="[^"]*favicon-circle\.png"/g, () => `href="${base}${ICON_FILE}"`) : named
      },
    },
  }
}
