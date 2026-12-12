# Work on the extension platform

**Use when:** changing the EPIC-3 vault extension platform. Not for personal tabs.

Read `docs/history/EPIC-3-LOCAL-EXTENSION-PLATFORM.md` first. Manifests validate through
`extensionManifestBlock` (semver compat); actions are declarative (`extensionActionBlock`);
runtime execution is sandboxed in main (`extensionRuntimeSandboxBlock`). Everything stays
feature-flagged off by default and local-only — no remote code.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
