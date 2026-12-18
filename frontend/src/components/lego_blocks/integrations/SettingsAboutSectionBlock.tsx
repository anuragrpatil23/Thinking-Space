import { SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'

/** Settings ▸ About. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export function SettingsAboutSectionBlock() {
  const electronVersions = window.electronAPI?.versions

  const rows: Array<{ label: string; value: string }> = electronVersions ? [
    { label: 'Thinking Space', value: electronVersions.app },
    { label: 'Electron', value: electronVersions.electron },
    { label: 'Chromium', value: electronVersions.chrome },
    { label: 'Node.js', value: electronVersions.node },
    { label: 'V8', value: electronVersions.v8 },
  ] : []

  return (
    <>
      <SettingsSectionHeaderBlock title="About" description="Runtime and version information." />
      <SettingsGroupBlock heading="Versions">
        {rows.length === 0 ? (
          <SettingsRowBlock label="Version info is only available in the Electron desktop app." />
        ) : rows.map(({ label, value }) => (
          <SettingsRowBlock
            key={label}
            label={label}
            control={<span className="font-mono text-body text-muted-foreground">{value}</span>}
          />
        ))}
      </SettingsGroupBlock>
    </>
  )
}
