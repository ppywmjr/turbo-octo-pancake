import { defineConfig } from 'vitest/config'

// Vitest config used exclusively by Stryker mutation testing.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['app/**/*.test.{ts,tsx}'],
  },
  resolve: {
    tsconfigPaths: true,
  },
  // Same virtual 'server-only' module as vitest.config.ts — required so the
  // dry run can resolve `import 'server-only'` in app/lib/serverFetch.ts.
  plugins: [{
    name: 'server-only-mock',
    enforce: 'pre',
    resolveId(id) {
      if (id === 'server-only') {
        return '\0virtual:server-only'
      }
    },
    load(id) {
      if (id === '\0virtual:server-only') {
        return 'export default {}'
      }
    },
  }],
})
