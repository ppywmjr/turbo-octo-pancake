// @ts-check
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
const config = {
  testRunner: 'vitest',
  // Explicitly load the plugin — required with pnpm's strict node_modules layout
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: {
    // Uses a dedicated config that runs only unit tests. Integration tests are
    // excluded because they require Docker (testcontainers), making per-mutant
    // runs impractically slow.
    configFile: 'vitest.stryker.config.ts',
  },
  // Only mutate application source files, not tests or generated code
  mutate: [
    'app/**/*.ts',
    '!app/**/*.test.ts',
    '!app/**/*.spec.ts',
    // Exclude serverFetch.ts - it's a utility with mock handling that uses 'server-only'
    // and has coverage analysis issues with Stryker's per-test mutation approach
    '!app/lib/serverFetch.ts',
    // Exclude serverFetch.mock.ts - dev-only mock fetch handler (active only when
    // NEXT_PUBLIC_USE_MOCKS=true), same rationale as serverFetch.ts above
    '!app/lib/serverFetch.mock.ts',
    // Exclude cookies/data.ts - static cookie-policy content (pure string-literal
    // data with no logic); mutating the copy text is meaningless
    '!app/lib/cookies/data.ts',
  ],
  coverageAnalysis: 'perTest',
  reporters: ['html', 'clear-text', 'progress', 'json'],
  htmlReporter: {
    fileName: 'reports/mutation/index.html',
  },
  timeoutMS: 10_000,
  timeoutFactor: 2,
}

export default config

