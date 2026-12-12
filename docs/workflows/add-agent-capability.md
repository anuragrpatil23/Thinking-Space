# Add an agent capability

**Use when:** `thinkspc` (and so any agent) needs to be able to do a new thing in the app.

1. Register the typed contract in `capabilityRegistryBlock.ts` (input/output schemas).
2. Implement via existing service orchestrators; route through `capabilityRouterOrch.ts`
   (policy + audit come free).
3. Rebuild the CLI bundle to test from the repo: `node frontend/scripts/bundle-cli.mjs`, then
   `./thinkspc <your.capability> ...`.
4. Update `docs/history/CAPABILITY_ROLLOUT_MATRIX.md` and, if fields changed, ADR-006.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
