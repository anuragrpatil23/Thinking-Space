// Whether an AI server is on this computer: the test behind "nothing leaves this Mac".
// The address must be this machine's own (loopback); one on the local network is another
// computer. A program on this machine can still pass a question on: Ollama does it for its
// cloud models, which it names `…-cloud`, so those are told apart by name.
// What cannot be seen from here is a gateway the person runs themselves on this machine that
// forwards to a service. That is their own set-up, and docs/personal-tabs/kit/aikit.md says so.

/** The address is this machine talking to itself. */
export function isThisComputerUrlBlock(url: string | URL): boolean {
  try {
    const { hostname } = typeof url === 'string' ? new URL(url) : url
    return hostname === 'localhost' || hostname === '::1' || hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(hostname)
  } catch {
    return false
  }
}

/** A model that a server on this machine only passes on to its maker's computers. */
export function isForwardedModelBlock(model: string): boolean {
  return /[:-]cloud$/i.test(model.trim())
}

/** A question that must stay here was about to go elsewhere. Its message is for the person. */
export class NotThisComputerProblemBlock extends Error {}

/**
 * The last check of a question that must not leave this computer, made where the address turns
 * into a request: what was checked before that can have changed while the question waited.
 * `body` is the request as it would be sent. Throws, or returns nothing.
 */
export function mustStayOnThisComputerBlock(baseUrl: string, body: string): void {
  if (!isThisComputerUrlBlock(baseUrl)) throw new NotThisComputerProblemBlock('The local model in Settings is on another computer, so it was not asked. Nothing was sent. Change its address in Settings, under AI.');
  let model: unknown;
  try { model = (JSON.parse(body) as { model?: unknown } | null)?.model; } catch { /* said below */ }
  if (typeof model !== 'string' || !model.trim()) throw new NotThisComputerProblemBlock('It is not known which model on this Mac would answer, so nothing was sent.');
  if (isForwardedModelBlock(model)) throw new NotThisComputerProblemBlock(`"${model}" runs on its maker's computers, not on this Mac, so it was not asked. Nothing was sent. Choose another model in Settings, under AI.`);
}
