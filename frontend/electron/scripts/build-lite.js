const path = require('path');
const { spawnSync } = require('child_process');

for (const script of ['compile-electron.mjs', 'bundle-engines.mjs']) {
  const result = spawnSync(process.execPath, [path.join(__dirname, '../../scripts', script)], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
