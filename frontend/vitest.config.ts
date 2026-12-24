import { defineConfig } from 'vitest/config'
import { BaseSequencer } from 'vitest/node'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { iconsInOneFile } from './scripts/test-pool/icons-in-one-file.mjs'
import { NEW_FOR_EACH } from './scripts/test-pool/left-behind.mjs'
import { modelDiagramEnginePlugin } from './modelDiagramEnginePlugin'

const ICONS = iconsInOneFile(fileURLToPath(new URL('.', import.meta.url)))

// Starts the files that took longest last time first, so that a 10 s file does not
// start last and set the whole run's time. Vitest means to do this by itself, but
// 2.1.9 writes the durations and never reads them back (`readFromCache` wants a
// minor version of 30 or more). This reads them; which tests run does not change.
// Delete it when an upgraded vitest reads its own record.
class SlowestFirstSequencer extends BaseSequencer {
  async sort(files: Parameters<BaseSequencer['sort']>[0]) {
    const { results } = this.ctx.cache
    try {
      const saved: { results: [string, { duration: number }][] } = JSON.parse(readFileSync(results.getCachePath()!, 'utf8'))
      results.updateResults(saved.results.map(([key, { duration }]) => ({
        filepath: join(this.ctx.config.root, key.slice(key.indexOf(':') + 1)),
        result: { state: 'pass', duration },
      })) as Parameters<typeof results.updateResults>[0])
    } catch {
      // No record yet, or one that cannot be read: vitest's own order (by size).
    }
    return super.sort(files)
  }
}

export default defineConfig({
  // Not the default inside `node_modules`: git worktrees share that by symlink, and
  // each one's run would overwrite the others' record of durations.
  cacheDir: '.cache/vitest',
  plugins: [modelDiagramEnginePlugin()],
  resolve: {
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      { find: '@excalidraw/excalidraw', replacement: fileURLToPath(new URL('./tests/mocks/excalidrawRuntimeMock.ts', import.meta.url)) },
      { find: /^@phosphor-icons\/react$/, replacement: ICONS },
    ],
  },
  test: {
    sequence: { sequencer: SlowestFirstSequencer },
    // Programs that take one file after another; the file says what makes that safe.
    pool: './scripts/test-pool/pool.mjs',
    server: { deps: { inline: NEW_FOR_EACH, external: [ICONS] } },
    // Without it each worker is registered with macOS as an app, over and over (the file says more).
    poolOptions: { forks: { execArgv: [`--import=${new URL('./scripts/quiet-process-title.mjs', import.meta.url).href}`] } },
    environment: 'node',
    setupFiles: ['./tests/setup/unmountAfterEach.ts'],
    // The default is 5 s. The slowest single tests take 3 to 4 s on an idle machine, so
    // with other agents' checks running beside this one they failed for no fault.
    testTimeout: 15_000,
    // .tsx too: @testing-library/react is a dependency but no component
    // test could ever run under a .ts-only include.
    // The private Gaps folder carries its own tests; absent in the public repo.
    // Personal tabs carry theirs in each tab's tests/ folder (docs/personal-tabs/TESTS.md);
    // a checkout without those folders simply has none.
    include: [
      'tests/**/*.test.{ts,tsx}',
      'src/personal_extension/thinkingspace-personal/tests/**/*.test.{ts,tsx}',
      'src/personal_extension/thinkingspace-personal/tabs/*/tests/**/*.test.{ts,tsx}',
      'src/personal_extension/my-tabs/*/tests/**/*.test.{ts,tsx}',
      'src/personal_extension/example-tabs/*/tests/**/*.test.{ts,tsx}',
      'src/personal_extension/reference-tabs/*/tests/**/*.test.{ts,tsx}',
    ],
  },
})
