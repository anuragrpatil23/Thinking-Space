# Add an agent capability

**Use when:** `thinkspc` (and so any agent) needs to be able to do a new thing in the app.

1. Open its area's file in `frontend/src/services/orchestrators/` (`noteCapabilitiesOrch.ts`,
   `organizerCapabilitiesOrch.ts`, `taskCapabilitiesOrch.ts`, …) and add it there, whole: its input and
   output types, what the list says of it, whether it is `readOnly`, its `flags` and `examples` for
   `thinkspc <name> --help`, and `run`, which calls the service orchestrators there are. Policy, the audit log and the answer's form come free. A write that can say
   beforehand what it would do gets a `preview`; without one a dry run is refused. A new area is a new
   file and its lines in `capabilityRegistryOrch.ts`.
2. A flag is read as text, unless its name is in one of the lists at the top of
   `frontend/scripts/agent/commandLineArgs.ts` (numbers, lists, switches, JSON).
3. Rebuild the CLI bundle to test from the repo: `node frontend/scripts/bundle-cli.mjs`, then
   `./thinkspc <your.capability> ...`.
4. Update `docs/history/CAPABILITY_ROLLOUT_MATRIX.md` and, if fields changed, ADR-006.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
