import type { ReactNode } from 'react'
import { useAiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { useLocalModelControlBlock } from '@/components/lego_blocks/hooks/shared/useLocalModelControlBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsFoldRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { cn } from '@/lib/utils'
import type { LocalModelBlock } from '@/services/lego_blocks/integrations/intelligence/localModelBlock'
import { spokenAiModelNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'
import { describeEngineStateBlock, ENGINE_DOT_CLASS } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import type { LocalModelSourceBlock } from '@/services/lego_blocks/units/intelligence/localModelProfileBlock'
import { fileSizeWordBlock } from '@/services/lego_blocks/units/linkedFolderFilesBlock'
import { isThisComputerUrlBlock } from '@/services/lego_blocks/units/thisComputerBlock'

/** "oMLX at 127.0.0.1:1234", or the address alone when the server does not say what it is. */
export function localModelPlaceBlock({ baseUrl, engineName }: Pick<LocalModelBlock, 'baseUrl' | 'engineName'>): string {
  let host = baseUrl
  try {
    host = new URL(baseUrl).host
  } catch {
    // Shown as it was typed.
  }
  return engineName ? `${engineName} at ${host}` : host
}

const count = (tokens: number) => tokens.toLocaleString('en-US')

const Value = ({ children }: { children: ReactNode }) => <span className="text-body tabular-nums text-muted-foreground">{children}</span>

/** Settings ▸ AI ▸ Local model: what answers, how it stands, and what is off about it. All of it is localModelBlock's word. */
export default function LocalModelSettingsBlock({ local, checking, onCheck, onUseLoaded, thinking, onThinking }: {
  local: LocalModelBlock
  checking: boolean
  onCheck: () => void
  /** Forget the saved model and use what is loaded; absent when it cannot be done from here. */
  onUseLoaded?: () => void
  /** undefined: thinks when a person asks, not in work of its own. */
  thinking: boolean | undefined
  onThinking: (value: boolean | null) => void
}) {
  const { profile, sources, available } = local
  const up = local.up === true
  const here = isThisComputerUrlBlock(local.baseUrl)
  const control = useLocalModelControlBlock(local.engine)
  const { running, queued } = useAiEngineStatusBlock()
  // What was cut off waits too, so while it is paused all of it is waiting.
  const waiting = local.engine.kind === 'paused' ? running + queued : 0
  // What is so, not what was asked for: until the server says it stopped, it is stopping.
  const state = control?.step === 'stopping' ? { tone: 'waiting' as const, label: 'Stopping…' }
    : control?.step === 'starting' ? { tone: 'waiting' as const, label: 'Starting…' }
      : local.engine.kind === 'unknown' && local.up !== null ? { tone: up ? 'ok' as const : 'down' as const, label: up ? 'Ready' : 'Off' }
        : local.engine.pausedBy === 'busy' ? { tone: 'paused' as const, label: 'Paused because the Mac is busy' }
          : describeEngineStateBlock(local.engine)
  // A pause that was meant is said above, by the state and the switches; it is not something wrong.
  const notices = local.notices.filter(({ kind }) => !(kind === 'off' && control && local.engine.pausedBy))

  const said = (source: LocalModelSourceBlock) => ({
    'server-tested': `Tested${here ? ' on this Mac' : ''}, says the server.`,
    server: 'From the server.',
    table: profile.basis === 'family' ? 'A guess, from the versions before it.' : 'From this app’s own list.',
    default: 'Nobody has said, so this is a careful guess.',
  })[source]
  const maximum = local.largerWindow
    ? ` The model’s maximum is ${count(local.largerWindow)}, not tested${here ? ' on this Mac' : ''}.`
    : ''
  const loaded = available.some(model => model.loaded)

  return (
    <SettingsGroupBlock
      heading="Local model"
      footnote={up && available.length > 1
        ? (loaded ? 'To use another one, load it on the server. This page follows.' : 'To use another one, choose it under AI model, above.')
        : undefined}
    >
      <SettingsRowBlock
        find="Local model"
        label={up && local.model ? <span title={local.model}>{spokenAiModelNameBlock(local.model)}</span> : 'Local model'}
        description={waiting > 0 ? `${localModelPlaceBlock(local)}. ${waiting === 1 ? '1 job waits' : `${waiting} jobs wait`} for it.` : localModelPlaceBlock(local)}
        inline
        control={(
          <span className="inline-flex items-center gap-1.5 text-label text-muted-foreground">
            <span className={cn('h-[7px] w-[7px] shrink-0 rounded-full', ENGINE_DOT_CLASS[state.tone])} />
            {state.label}
          </span>
        )}
      />
      {control && (
        <>
          <SettingsRowBlock
            label="Run the local model"
            description="Off asks the program that runs it to stop it and free its memory. Work for it waits."
            inline
            control={<Switch checked={control.wish.mode === 'auto'} onCheckedChange={on => control.change({ mode: on ? 'auto' : 'off' })} aria-label="Run the local model" />}
          />
          <SettingsRowBlock
            label="Give way when the Mac is busy"
            description="It is asked to stop while other work needs the Mac, and to go on after."
            inline
            control={<Switch checked={control.wish.giveWayWhenBusy} onCheckedChange={giveWayWhenBusy => control.change({ giveWayWhenBusy })} aria-label="Give way when the Mac is busy" />}
          />
          {control.step === 'late' && (
            <SettingsRowBlock
              className="bg-warning-vivid/10"
              leading={<span className="h-[7px] w-[7px] shrink-0 rounded-full bg-warning-vivid" aria-hidden />}
              description={<span className="text-body text-foreground">{local.engine.controlRefused
                ? `The program that runs the model says no: ${local.engine.controlRefused}`
                : 'Your choice is saved, but the program that runs the model has not taken it yet.'}</span>}
              control={<Button type="button" size="sm" variant="outline" disabled={checking} onClick={onCheck}>{checking ? 'Checking…' : 'Check again'}</Button>}
            />
          )}
        </>
      )}
      {notices.map(({ kind, text }) => (
        <SettingsRowBlock
          key={kind}
          className="bg-warning-vivid/10"
          leading={<span className="h-[7px] w-[7px] shrink-0 rounded-full bg-warning-vivid" aria-hidden />}
          description={<span className="text-body text-foreground">{text}</span>}
          control={kind === 'other-model' && onUseLoaded
            ? <Button type="button" size="sm" variant="outline" onClick={onUseLoaded}>Use whatever is loaded</Button>
            : kind === 'off' || kind === 'no-model' || kind === 'refused'
              ? <Button type="button" size="sm" variant="outline" disabled={checking} onClick={onCheck}>{checking ? 'Checking…' : 'Check again'}</Button>
              : undefined}
        />
      ))}
      <SettingsRowBlock
        label="Thinks first"
        description="Slower, and often better."
        inline
        control={(
          <NativeSelectBlock
            value={thinking === undefined ? 'asked' : thinking ? 'always' : 'never'}
            onChange={event => onThinking(event.target.value === 'asked' ? null : event.target.value === 'always')}
            aria-label="Local model thinks first"
          >
            <option value="asked">When you ask</option>
            <option value="always">Always</option>
            <option value="never">Never</option>
          </NativeSelectBlock>
        )}
      />
      {up && local.model && (
        <SettingsFoldRowBlock label="What it can do" description={`Reads up to ${count(profile.contextWindow)} tokens`}>
          <SettingsRowBlock
            label="Reads at once"
            description={`${said(sources.contextWindow)}${maximum}`}
            inline
            control={<Value>{count(profile.contextWindow)} tokens</Value>}
          />
          {profile.hasReasoningMode ? (
            <SettingsRowBlock
              label="Thinking can be turned off"
              description={local.canSwitchThinking ? said(sources.thinking) : 'This server has no switch for it that this app knows.'}
              inline
              control={<Value>{local.canSwitchThinking ? 'Yes' : 'No'}</Value>}
            />
          ) : (
            <SettingsRowBlock label="Thinks" description={said(sources.thinking)} inline control={<Value>No</Value>} />
          )}
          <SettingsRowBlock label="Tools" description={profile.supportsTools ? `${said(sources.tools)} Nothing in this app uses them yet.` : said(sources.tools)} inline control={<Value>{profile.supportsTools ? 'Yes' : 'Not used'}</Value>} />
          <SettingsRowBlock
            label="Structured answers"
            description={profile.supportsJsonSchema ? said(sources.jsonSchema) : 'Asked for in words instead.'}
            inline
            control={<Value>{profile.supportsJsonSchema ? 'Yes' : 'Not used'}</Value>}
          />
        </SettingsFoldRowBlock>
      )}
      {up && available.length > 0 && (
        <SettingsFoldRowBlock label={here ? 'Models on this Mac' : 'Models on the server'} description={`${available.length}${loaded ? ', one loaded' : ''}`}>
          {available.map(model => (
            <SettingsRowBlock
              key={model.id}
              label={<span title={model.id}>{spokenAiModelNameBlock(model.id)}</span>}
              description={model.loadable === false ? `Can’t be loaded${model.why ? `: ${model.why}` : ''}` : undefined}
              inline
              control={(model.sizeBytes || model.loaded) && (
                <>
                  {model.sizeBytes && <Value>{fileSizeWordBlock(model.sizeBytes)}</Value>}
                  {model.loaded && <span className="rounded-md bg-success-vivid/15 px-1.5 py-0.5 text-caption font-medium text-success-strong">Loaded</span>}
                </>
              )}
            />
          ))}
        </SettingsFoldRowBlock>
      )}
    </SettingsGroupBlock>
  )
}
