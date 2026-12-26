// Bundle the thinkspc CLI (capabilityRunner.ts + all its deps) into a single
// self-contained ESM file that the Electron-as-Node shim can invoke.
//
// Output: frontend/electron/resources/cli/thinkspc-runner.mjs
//
// Invoked as part of the electron build (see frontend/electron/package.json).
// Also runnable standalone for dev: `node frontend/scripts/bundle-cli.mjs`, and
// with `--out <file>` to look at one without replacing the app's.

import { build } from 'esbuild';
import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FRONTEND = resolve(__dirname, '..');
const ENTRY = resolve(FRONTEND, 'scripts/agent/capabilityRunner.ts');
const asked = process.argv.indexOf('--out');
const OUT = asked > 0 ? resolve(process.argv[asked + 1]) : resolve(FRONTEND, 'electron/resources/cli/thinkspc-runner.mjs');

await mkdir(dirname(OUT), { recursive: true });

// Skills (`thinkspc skill.*`, see src/services/lego_blocks/units/skillContractBlock.ts):
// every <root>/<name>/ with a contract.json, embedded so the CLI stays one file.
// The private F9 folder is read only when it is present.
const SKILL_ROOTS = [
  resolve(FRONTEND, 'src/skills'),
  resolve(FRONTEND, 'src/personal_extension/thinkingspace-personal/skills'),
];

async function filesUnder(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await filesUnder(full));
    else out.push(full);
  }
  return out;
}

async function collectSkills() {
  const skills = [];
  for (const root of SKILL_ROOTS) {
    for (const entry of await readdir(root, { withFileTypes: true }).catch(() => [])) {
      if (!entry.isDirectory()) continue;
      const dir = join(root, entry.name);
      const contractPath = join(dir, 'contract.json');
      if (!(await stat(contractPath).catch(() => null))) continue;
      const contract = JSON.parse(await readFile(contractPath, 'utf8'));
      const instructions = await readFile(join(dir, 'SKILL.md'), 'utf8').catch(() => '');
      const files = {};
      for (const file of await filesUnder(dir)) {
        const rel = relative(dir, file);
        if (rel === 'contract.json' || rel === 'SKILL.md') continue;
        files[rel] = await readFile(file, 'utf8');
      }
      skills.push({ contract, instructions, files });
    }
  }
  return skills;
}

const SKILLS = await collectSkills();
console.log(`[bundle-cli] skills: ${SKILLS.map((g) => g.contract.name).join(', ') || 'none'}`);

// Commands a tab brings: the `command.ts` in its folder (docs/personal-tabs/COMMANDS.md). Only from
// the private folder: a person's own tabs (my-tabs) are not looked at, for the reason given there.
const TAB_ROOT = resolve(FRONTEND, 'src/personal_extension/thinkingspace-personal/tabs');
const TAB_COMMANDS = [];
for (const entry of await readdir(TAB_ROOT, { withFileTypes: true }).catch(() => [])) {
  const file = join(TAB_ROOT, entry.name, 'command.ts');
  if (entry.isDirectory() && await stat(file).catch(() => null)) TAB_COMMANDS.push({ tab: entry.name, file });
}
console.log(`[bundle-cli] tab commands: ${TAB_COMMANDS.map(({ tab }) => tab).join(', ') || 'none'}`);
/** Writes the list that scripts/agent/tabCommandsFound.ts leaves empty. */
const tabCommands = {
  name: 'tab-commands',
  setup(bundle) {
    bundle.onLoad({ filter: /[\\/]scripts[\\/]agent[\\/]tabCommandsFound\.ts$/ }, () => ({
      contents: `${TAB_COMMANDS.map(({ file }, at) => `import command${at} from ${JSON.stringify(file)};`).join('\n')}\nexport const TAB_COMMANDS = [${TAB_COMMANDS.map((_, at) => `command${at}`).join(', ')}];`,
      loader: 'ts',
      resolveDir: FRONTEND,
    }));
  },
};

// The drawing kit (`thinkspc drawing *`): one plain script a page can carry. Not
// minified, because the copy beside a page is there to be read and changed.
const kit = await build({
  entryPoints: [resolve(FRONTEND, 'src/services/lego_blocks/integrations/drawingKitEntryBlock.ts')],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2021',
  legalComments: 'none',
  banner: { js: '// The drawing kit. Sets `kit`. This copy belongs to the page beside it: change it freely.\n// Guide: thinkspc skill get --name drawings' },
});
const KIT = kit.outputFiles[0].text;
if (/from ["']three["']|REVISION/.test(KIT)) throw new Error('The drawing kit must hold no three.js.');
console.log(`[bundle-cli] drawing kit: ${(KIT.length / 1024).toFixed(1)} KB`);
// Its model part (kit.model): the engine's layout and object maker, put in by build only where a page uses it. Minified: it is the engine, not the page's to edit.
const modelPart = await build({
  entryPoints: [resolve(FRONTEND, 'src/services/lego_blocks/integrations/drawingModelEntryBlock.ts')],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2021',
  minify: true,
  legalComments: 'none',
});
const MODEL_PART = modelPart.outputFiles[0].text;
// The transformer part (kit.transformer): the runner as a worker's script, and what starts it.
const iife = async (entry, define = {}) => (await build({ entryPoints: [resolve(FRONTEND, entry)], bundle: true, write: false, format: 'iife', target: 'es2021', minify: true, legalComments: 'none', define })).outputFiles[0].text;
const WORKER = await iife('src/services/lego_blocks/integrations/drawingTransformerWorkerBlock.ts');
const TRANSFORMER_PART = await iife('src/services/lego_blocks/integrations/drawingTransformerEntryBlock.ts', { __THINKSPC_TRANSFORMER_WORKER__: JSON.stringify(WORKER) });
console.log(`[bundle-cli] drawing kit transformer part: ${(TRANSFORMER_PART.length / 1024).toFixed(1)} KB`);
if (/from ["']three["']|REVISION/.test(MODEL_PART)) throw new Error('The model part of the drawing kit must hold no three.js.');
console.log(`[bundle-cli] drawing kit model part: ${(MODEL_PART.length / 1024).toFixed(1)} KB`);

// Node 20+ ESM doesn't auto-resolve __dirname; banner provides shims.
const NODE_BANNER = {
  js: [
    "import { createRequire as __thinkspcCreateRequire } from 'node:module';",
    "import { fileURLToPath as __thinkspcFileURLToPath } from 'node:url';",
    "import { dirname as __thinkspcDirname } from 'node:path';",
    "const require = __thinkspcCreateRequire(import.meta.url);",
    "const __filename = __thinkspcFileURLToPath(import.meta.url);",
    "const __dirname = __thinkspcDirname(__filename);",
  ].join('\n'),
};

const result = await build({
  entryPoints: [ENTRY],
  outfile: OUT,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  banner: NODE_BANNER,
  // Keep names + don't minify for sane stack traces; size is not a concern
  // (one file, a few MB at worst).
  minify: false,
  sourcemap: false,
  keepNames: true,
  legalComments: 'none',
  // Mark Node built-ins as external so esbuild doesn't try to bundle them.
  external: [
    'node:*',
    'electron',
  ],
  define: {
    __THINKSPC_SKILLS__: JSON.stringify(SKILLS),
    __THINKSPC_DRAWING_KIT__: JSON.stringify(KIT),
    __THINKSPC_DRAWING_MODEL__: JSON.stringify(MODEL_PART),
    __THINKSPC_DRAWING_TRANSFORMER__: JSON.stringify(TRANSFORMER_PART),
    // Shared code reads Vite's build-time env (e.g. staticWebBuildBlock); the
    // CLI is not a Vite build, so every flag there is simply unset.
    'import.meta.env': '{}',
  },
  plugins: [tabCommands],
  logLevel: 'info',
  metafile: true,
});

// "Bring stopped sessions back" (Settings, This Mac): launchd starts it every minute, so it is a small file of its own.
const watch = await build({
  entryPoints: [resolve(FRONTEND, 'scripts/agent/sessionsWatchMain.ts')],
  outfile: join(dirname(OUT), 'sessions-watch.mjs'),
  bundle: true, platform: 'node', format: 'esm', target: 'node20', banner: NODE_BANNER, keepNames: true, legalComments: 'none',
  external: ['node:*', 'electron'], define: { 'import.meta.env': '{}' }, metafile: true,
});
console.log(`[bundle-cli] sessions watch: ${(Object.values(watch.metafile.outputs)[0].bytes / 1024).toFixed(1)} KB`);

const totalBytes = Object.values(result.metafile.outputs).reduce((n, o) => n + o.bytes, 0);
console.log(`[bundle-cli] wrote ${OUT} (${(totalBytes / 1024).toFixed(1)} KB)`);

// Run once as it will be: a tab's command that takes a name the app has, or cannot be
// loaded, would otherwise stop every `thinkspc` command, and only after it was shipped.
if (TAB_COMMANDS.length > 0) {
  try {
    await promisify(execFile)(process.execPath, [OUT, '--json', 'list'], { maxBuffer: 16 * 1024 * 1024 });
  } catch (error) {
    await rm(OUT, { force: true });
    console.error(`[bundle-cli] ${String(error.stderr || error.message).trim()}`);
    process.exit(1);
  }
}
