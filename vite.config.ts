import { defineConfig } from 'vite'
import pkg from './package.json' with { type: 'json' }
import { rawAssets } from './scripts/raw-assets.ts'

// Playground: `pnpm dev` → http://localhost:5173
export default defineConfig({
  root: 'playground',
  plugins: [rawAssets()],
  define: { __VERSION__: JSON.stringify(pkg.version) },
})
