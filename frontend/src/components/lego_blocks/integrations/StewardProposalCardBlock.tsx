import type { StewardMetadataSuggestion } from '@/services/orchestrators/stewardMetadataOrch'
import type { useStewardProposalBlock } from '@/components/lego_blocks/hooks/integrations/useStewardProposalBlock'
import { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { TextAreaFieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'

/** The proposal editor's fields: the kit's labelled fields. */
function ProposalTextField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (next: string) => void; disabled?: boolean }) {
  return <TextAreaFieldBlock label={label} value={value} onChange={onChange} disabled={disabled} rows={3} />
}

function ProposalLineField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (next: string) => void; disabled?: boolean }) {
  return <TextFieldBlock label={label} value={value} onChange={onChange} disabled={disabled} />
}

function parseTagsInput(raw: string): string[] {
  return raw
    .split(',')
    .map(tag => tag.trim())
    .filter(Boolean)
}

function ProposalFields({ suggestion, onPatch, disabled }: { suggestion: StewardMetadataSuggestion; onPatch: (patch: Partial<StewardMetadataSuggestion>) => void; disabled?: boolean }) {
  return (
    <>
      <ProposalTextField
        label="Summary"
        value={suggestion.summary}
        onChange={(next) => onPatch({ summary: next })}
        disabled={disabled}
      />

      <div className="space-y-1">
        <ProposalLineField
          label="Tags (comma separated)"
          value={suggestion.tags.join(', ')}
          onChange={(next) => onPatch({ tags: parseTagsInput(next) })}
          disabled={disabled}
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <ProposalLineField
            label="Suggested epic key"
            value={suggestion.suggestedEpicKey ?? ''}
            onChange={(next) => onPatch({ suggestedEpicKey: next.trim() || undefined })}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1">
          <ProposalLineField
            label="Suggested idea key"
            value={suggestion.suggestedIdeaKey ?? ''}
            onChange={(next) => onPatch({ suggestedIdeaKey: next.trim() || undefined })}
            disabled={disabled}
          />
        </div>
      </div>

      <ProposalTextField
        label="Rationale"
        value={suggestion.rationale}
        onChange={(next) => onPatch({ rationale: next })}
        disabled={disabled}
      />
    </>
  )
}

function ProposalText({ suggestion }: { suggestion: StewardMetadataSuggestion }) {
  return (
    <>
      <p className="text-label leading-4 text-foreground">{suggestion.summary}</p>

      {(suggestion.tags?.length ?? 0) > 0 && (
        <div className="flex flex-wrap gap-1">
          {suggestion.tags.map((tag) => (
            <ChipBadgeBlock key={tag} tone="neutral" size="sm">{tag}</ChipBadgeBlock>
          ))}
        </div>
      )}

      <div className="text-caption text-muted-foreground">
        Suggested epic: {suggestion.suggestedEpicKey || 'none'} | Suggested idea: {suggestion.suggestedIdeaKey || 'none'}
      </div>

      <div className="text-caption text-muted-foreground">
        {suggestion.rationale}
      </div>
    </>
  )
}

/** The proposal itself: read or edited, then accepted or rejected. */
export default function StewardProposalCardBlock({ steward, disabled }: { steward: ReturnType<typeof useStewardProposalBlock>; disabled: boolean }) {
  const { proposal, proposalEditMode, setProposalEditMode, accepting, dismissProposal, updateProposalSuggestion, normalizeProposal } = steward
  if (!proposal) return null
  return (
    <div className="space-y-2 rounded-control bg-muted/60 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-label leading-4 font-semibold text-muted-foreground">
          Purpose proposal
        </div>
        <div className="flex items-center gap-2">
          <div className="text-caption text-muted-foreground">
            {new Date(proposal.generatedAt).toLocaleString()}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setProposalEditMode(prev => !prev)}
            onPointerEnter={preloadInlineEditorBlock}
            disabled={disabled}
          >
            {proposalEditMode ? 'Done' : 'Edit'}
          </Button>
        </div>
      </div>

      {proposalEditMode ? (
        <ProposalFields suggestion={proposal.suggestion} onPatch={updateProposalSuggestion} disabled={disabled} />
      ) : (
        <ProposalText suggestion={proposal.suggestion} />
      )}

      {proposalEditMode && (
        <div className="flex items-center justify-between gap-2">
          <div className="text-caption text-muted-foreground">
            Edit before applying.
          </div>
          <Button variant="outline" size="sm"
            type="button"
            onClick={normalizeProposal}
            disabled={disabled}
          >
            Normalize Fields
          </Button>
        </div>
      )}

      <div className="flex items-center gap-2">
        <Button type="button" size="sm" busy={accepting.busy} onClick={() => { void accepting.run() }} disabled={disabled}>
          Accept
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={dismissProposal} disabled={disabled || accepting.busy}>
          Reject
        </Button>
      </div>
    </div>
  )
}
