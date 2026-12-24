# Capabilities

Part of the [key blocks reference](README.md). **Open when:** touching what an agent or `thinkspc` can do.

In `frontend/src/services/orchestrators/`, but for the first:

- `frontend/src/services/lego_blocks/units/capabilityAreaBlock.ts`: the form of one capability. Everything about it is in one place: words for the list, `readOnly`, the flags and examples of `--help`, `run`, `preview` for a dry run, the files it touched for the audit log. Policy and the dry run ask `readOnly`; there is no list of writes beside it, because two such lists once drifted and a dry run wrote.
- `noteCapabilitiesOrch.ts`, `organizerCapabilitiesOrch.ts`, `taskCapabilitiesOrch.ts`, `captureCapabilitiesOrch.ts`, `toolCapabilitiesOrch.ts`, `skillCapabilitiesOrch.ts`, `telegramCapabilitiesOrch.ts`, `aiActivityCapabilitiesOrch.ts`: the capabilities, by area.
- `capabilityRegistryOrch.ts`: joins the areas with the command line's own (`commandLineCapabilityBlock.ts`) and those a person's tabs bring. The order there is the order `thinkspc list` prints.
- `capabilityRouterOrch.ts`: carries one out, with policy, dry run and audit log the same for all.
- `organizerStatusOrch.ts`: a node's type, record kind and task status kept in step, and an epic's status with its tasks'.

The command line is `frontend/scripts/agent/`:

- `capabilityRunner.ts`: the entry. Takes one command, brings the notes index up to date when the command needs it, calls the router, prints.
- `commandLineArgs.ts`: from what was typed to the call it means: shortcuts, flags, values from files.
- `commandHelp.ts` prints help, `answerText.ts` and `plainAnswer.ts` the answers.
- `nodeVaultFs.ts` is the vault on the disk, `notesIndexSnapshot.ts` the index kept between two runs, `runnerEnvironment.ts` what the app's code expects of a page, `organizerContext.ts` a link to the organizer turned into commands.
