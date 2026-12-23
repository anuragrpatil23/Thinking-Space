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
