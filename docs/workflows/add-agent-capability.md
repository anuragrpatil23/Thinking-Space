# Add an agent capability

**Use when:** `thinkspc` (and so any agent) needs to be able to do a new thing in the app.

1. Open its area's file in `frontend/src/services/orchestrators/` (`noteCapabilitiesOrch.ts`,
   `organizerCapabilitiesOrch.ts`, `taskCapabilitiesOrch.ts`, …) and add it there, whole: its input and
   output types, what the list says of it, whether it is `readOnly`, and `run`, which calls the service
   orchestrators there are. Policy, the audit log and the answer's form come free. A write that can say
   beforehand what it would do gets a `preview`; without one a dry run is refused. A new area is a new
   file and its lines in `capabilityRegistryOrch.ts`.
2. For `thinkspc <name> --help`: its flags and examples in `frontend/scripts/agent/capabilityRunner.ts`.
3. Rebuild the CLI bundle to test from the repo: `node frontend/scripts/bundle-cli.mjs`, then
   `./thinkspc <your.capability> ...`.
4. Update `docs/history/CAPABILITY_ROLLOUT_MATRIX.md` and, if fields changed, ADR-006.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
