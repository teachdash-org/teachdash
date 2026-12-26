import { defineConfig, mergeConfig } from 'vitest/config'
import config from './vite.config.ts'

// The unit tests with late answers (`scripts/frontend-files late`).
export default mergeConfig(
  config,
  defineConfig({ test: { setupFiles: ['vitest-late-setup.ts'] } }),
)
