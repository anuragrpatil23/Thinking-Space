// What a test drew is taken down when it ends. @testing-library/react does that by itself where it finds
// `afterEach` as a global, which vitest does not make one. Left up, a component's timer could tick once more
// after the page was gone, and a loaded Mac failed the whole run for it ("window is not defined").
import { afterEach } from 'vitest'

Object.assign(globalThis, { afterEach })

// jsdom makes no address for a file. A test that looks at one says its own.
URL.createObjectURL ??= () => 'blob:made-up'
URL.revokeObjectURL ??= () => undefined
