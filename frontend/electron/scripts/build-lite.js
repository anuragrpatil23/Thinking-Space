const path = require('path');
const { spawnSync } = require('child_process');

const npxCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx';

const result = spawnSync(npxCommand, ['tsc'], {
  cwd: path.join(__dirname, '..'),
  env: process.env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.status !== 0) process.exit(result.status ?? 1);

const engines = spawnSync(process.execPath, [path.join(__dirname, '../../scripts/bundle-engines.mjs')], { stdio: 'inherit' });
process.exit(engines.status ?? 1);
