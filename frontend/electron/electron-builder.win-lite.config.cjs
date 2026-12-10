// The lite Windows build once existed to leave out the embedded terminal's
// native module. The terminal is gone, so lite now differs from the full build
// only in skipping the native rebuild (see cmd_win_lite in build.sh).
module.exports = require('./electron-builder.config.json');
