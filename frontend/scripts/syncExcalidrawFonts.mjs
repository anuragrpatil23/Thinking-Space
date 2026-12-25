import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const frontendRoot = resolve(scriptDir, '..')
const sourceDir = resolve(frontendRoot, 'node_modules', '@excalidraw', 'excalidraw', 'dist', 'prod', 'fonts')
const targetDir = resolve(frontendRoot, 'public', 'fonts')

if (!existsSync(sourceDir)) {
  throw new Error(
    `[syncExcalidrawFonts] source fonts directory not found: ${sourceDir}. Run npm install in frontend first.`
  )
}

/** Every file under a folder with its size. A font's name has its content's hash in it. */
const listOf = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  .map((entry) => { const file = join(entry.parentPath, entry.name); return `${file.slice(dir.length)} ${statSync(file).size}` }).sort().join('\n')

// Left alone when it is in step: a build beside the whole check took the folder away while eslint was reading it.
if (!existsSync(targetDir) || listOf(targetDir) !== listOf(sourceDir)) {
  mkdirSync(resolve(frontendRoot, 'public'), { recursive: true })
  rmSync(targetDir, { recursive: true, force: true })
  cpSync(sourceDir, targetDir, { recursive: true })
  console.log('[syncExcalidrawFonts] synced Excalidraw fonts to public/fonts')
}
