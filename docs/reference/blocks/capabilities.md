# Capabilities

Part of the [key blocks reference](README.md). **Open when:** touching what an agent or `thinkspc` can do.

In `frontend/src/services/orchestrators/`, but for the first:

- `frontend/src/services/lego_blocks/units/capabilityAreaBlock.ts`: the form of one capability. Everything about it is in one place: words for the list, `readOnly`, `run`, `preview` for a dry run, the files it touched for the audit log. Policy and the dry run ask `readOnly`; there is no list of writes beside it, because two such lists once drifted and a dry run wrote.
- `noteCapabilitiesOrch.ts`, `organizerCapabilitiesOrch.ts`, `taskCapabilitiesOrch.ts`, `captureCapabilitiesOrch.ts`, `toolCapabilitiesOrch.ts`, `skillCapabilitiesOrch.ts`, `telegramCapabilitiesOrch.ts`, `aiActivityCapabilitiesOrch.ts`: the capabilities, by area.
- `capabilityRegistryOrch.ts`: joins the areas with the command line's own (`commandLineCapabilityBlock.ts`) and those a person's tabs bring. The order there is the order `thinkspc list` prints.
- `capabilityRouterOrch.ts`: carries one out, with policy, dry run and audit log the same for all.
- `organizerStatusOrch.ts`: a node's type, record kind and task status kept in step, and an epic's status with its tasks'.
