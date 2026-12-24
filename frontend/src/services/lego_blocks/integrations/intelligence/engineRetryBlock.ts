// Asks a provider, and asks again when the local engine died under the question. The engine's
// supervisor brings it back; a question that was running at two deaths in a row is the likely
// cause of them and is not sent a third time (docs/reference/blocks/intelligence.md).

import {
  isEngineSupervisedBlock,
  waitForEngineReadyBlock,
} from '@/services/lego_blocks/integrations/intelligence/engineMonitorBlock'
import type { IntelligenceProvider } from '@/services/lego_blocks/integrations/intelligence/providers/providerInterfaceBlock'
import type { IntelligenceRequest, IntelligenceResponse } from '@/services/lego_blocks/units/intelligence/intelligenceRequestBlock'

/** Retries after the engine dies under a request, each sent only once the
 *  engine reports ready again. */
const MAX_ENGINE_RETRIES = 2

/** The connection dropped or the server failed mid-request — the engine died
 *  or is restarting — as opposed to the request itself being wrong. Only the
 *  local engine is retried: it is the one with a supervisor bringing it back. */
function isEngineDeathBlock(err: unknown, providerId: string): boolean {
  if (providerId !== 'openai-compat') return false
  if (err instanceof DOMException) return false
  const status = err && typeof err === 'object' && 'httpStatus' in err
    ? (err as { httpStatus?: number }).httpStatus
    : undefined
  if (typeof status === 'number') return status >= 500
  // fetch rejects with TypeError on refused/reset connections.
  return err instanceof TypeError
}

function makeTimeoutSignalBlock(caller: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; cancel: () => void } {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException('timeout', 'TimeoutError')), timeoutMs)
  const cancelCaller = caller
    ? () => {
      if (caller.aborted) controller.abort(caller.reason)
      else caller.addEventListener('abort', () => controller.abort(caller.reason), { once: true })
    }
    : null
  cancelCaller?.()
  return { signal: controller.signal, cancel: () => clearTimeout(timer) }
}

/** `request.requestId` stays the same for every try, so the engine's failure record can name it.
 *  Throws what the provider threw, or an error with `engineCrash` when the tries ran out. */
export async function askThroughEngineDeathsBlock({ provider, request, stop, timeoutMs, onRetry }: {
  provider: IntelligenceProvider
  request: IntelligenceRequest
  /** The caller or the person gave up. */
  stop: AbortSignal
  timeoutMs: number
  onRetry: (retry: { attempt: number; waitingForEngine: boolean }) => void
}): Promise<IntelligenceResponse> {
  const implicatedFailures = new Set<string>()
  let consecutiveDeaths = 0
  for (let attempt = 0; ; attempt += 1) {
    // A fresh timeout per attempt: time spent waiting for a restart is not
    // time the request spent running.
    const { signal, cancel } = makeTimeoutSignalBlock(stop, timeoutMs)
    try {
      return await provider.chat(request, signal)
    } catch (err) {
      // Unsupervised servers have nothing bringing them back, so waiting on
      // them could be forever; they fail as they always did.
      if (stop.aborted || !isEngineDeathBlock(err, provider.id) || !isEngineSupervisedBlock()) throw err
      if (attempt >= MAX_ENGINE_RETRIES) {
        throw Object.assign(new Error(`Engine failed ${attempt + 1} times under this job`), {
          engineCrash: { attempts: attempt + 1, poison: false },
        })
      }
      onRetry({ attempt: attempt + 1, waitingForEngine: true })
      const engine = await waitForEngineReadyBlock(stop)
      // Was this job running when the engine died? A death names its
      // in-flight requests; recycles and unsupervised engines name none,
      // and an already-counted record is not a new death.
      const failure = engine.lastFailure
      const failureId = failure ? failure.id ?? `${failure.at ?? ''}|${failure.reason ?? ''}` : ''
      const isImplicated = failure && !implicatedFailures.has(failureId) && failure.inFlight.some(f => f.requestId === request.requestId)
      // Stopped on purpose, not died: it runs again as if this try had not been, however often that happens.
      if (engine.wasPlannedStop && !isImplicated) {
        onRetry({ attempt, waitingForEngine: false })
        attempt -= 1
        continue
      }
      if (isImplicated) {
        implicatedFailures.add(failureId)
        consecutiveDeaths += 1
      } else {
        consecutiveDeaths = 0
      }
      if (consecutiveDeaths >= 2) {
        throw Object.assign(new Error('Engine died twice while running this job — not retrying it'), {
          engineCrash: { attempts: attempt + 1, poison: true, lastFailure: failure },
        })
      }
      onRetry({ attempt: attempt + 1, waitingForEngine: false })
    } finally {
      cancel()
    }
  }
}
