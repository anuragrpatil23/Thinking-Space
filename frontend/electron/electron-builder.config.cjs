// The packaging settings: electron-builder.config.json, with this copy's own name, icon and bundle id
// on top when it has them (docs/reference/APP-IDENTITY.md).
const { buildIcons, electronBuilderConfig, readAppIdentity } = require('../scripts/app-identity.cjs');

const identity = readAppIdentity();
module.exports = electronBuilderConfig(require('./electron-builder.config.json'), identity, buildIcons(identity));
