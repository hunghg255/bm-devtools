import { defineConfig } from 'vitest/config'
import pkg from './package.json' with { type: 'json' }
import { rawAssets } from './scripts/raw-assets.ts'

export default defineConfig({
  plugins: [rawAssets()],
  define: { __VERSION__: JSON.stringify(pkg.version) },
  test: {
    environment: 'happy-dom',
    include: ['test/**/*.test.ts'],
  },
})
