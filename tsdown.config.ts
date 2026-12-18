import { defineConfig, type UserConfig } from 'tsdown'
import pkg from './package.json' with { type: 'json' }
import { rawAssets } from './scripts/raw-assets.ts'

const shared: UserConfig = {
  platform: 'browser',
  // es2022 keeps native class fields / #private (no WeakMap helpers); the UI already needs
  // container queries + color-mix (Chrome 111, Safari 16.2, Firefox 113)
  target: 'es2022',
  plugins: [rawAssets()],
  define: { __VERSION__: JSON.stringify(pkg.version) },
  sourcemap: false,
  // escape non-ASCII (…, ›, —) so the bundle is safe on servers that omit `charset=utf-8`
  outputOptions: { charset: 'ascii' },
}

export default defineConfig([
  {
    ...shared,
    entry: { index: 'src/index.ts' },
    format: 'esm',
    dts: true,
    minify: true,
    clean: true,
  },
  {
    ...shared,
    entry: { 'bm-devtools': 'src/iife.ts' },
    format: 'iife',
    globalName: 'bmDevtools',
    dts: false,
    minify: true,
    clean: false,
  },
])
