// Loaded before a test runner (scripts/check.mjs, vitest.config.ts). On a Mac, a Node program that
// sets its own title is registered as an app with launchservicesd. vitest does so in every worker for
// every test file, and with several checks at once that service used three processors, and opening a
// window or a tab took minutes (2026-12-23). Not a plain value: writing one sets the title too.
Object.defineProperty(process, 'title', { get: () => 'node', set: () => {}, configurable: true, enumerable: true })
