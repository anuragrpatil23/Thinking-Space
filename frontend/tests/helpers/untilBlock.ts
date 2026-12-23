import { onTestFinished } from 'vitest'

/**
 * Wait for the thing itself: ask again until `check` stops throwing. It has no
 * limit of its own, only the test's: on a busy Mac a set number of milliseconds
 * is over before the work has had its turn. For "nothing happens" use a short
 * wait instead, which a slow machine cannot fail.
 */
export async function untilBlock<T>(check: () => T | Promise<T>): Promise<T> {
  let waitingFor: unknown = null
  let testIsOver = false
  onTestFinished(() => {
    testIsOver = true
    if (waitingFor) console.error('The test ended still waiting for this:', waitingFor)
  })
  for (;;) {
    try {
      const answer = await check()
      waitingFor = null
      return answer
    } catch (error) {
      waitingFor = error
      if (testIsOver) throw error
    }
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}
