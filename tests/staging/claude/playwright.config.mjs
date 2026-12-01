import { defineConfig, devices } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Suite funcional de Claude contra el Supabase LOCAL de Codex (docs/engineering/STAGING.md).
// STAGING_CONFIG apunta al .staging/config.json generado por `npm run staging:seed`.
// STAGING_APP_DIR apunta a un checkout ya compilado con .staging/app.env.local.
// Puerto 43189: no interfiere con Codex (43188) ni con el servidor manual de Claude (3100).
const configPath = process.env.STAGING_CONFIG || new URL('../../../.staging/config.json', import.meta.url)
const cfg = JSON.parse(readFileSync(configPath, 'utf8'))
if (new URL(cfg.url).hostname !== '127.0.0.1') throw new Error('Claude staging tests only run against loopback Supabase')

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.mjs$/,
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  // El reporte va al test-results/ de la raíz (ignorado), no junto a esta configuración.
  reporter: [['line'], ['json', { outputFile: resolve(process.cwd(), 'test-results/claude-staging-results.json') }]],
  use: { baseURL: 'http://127.0.0.1:43189', trace: 'retain-on-failure', acceptDownloads: true, ...devices['Desktop Chrome'] },
  webServer: {
    command: 'npm run start -- --hostname 127.0.0.1 --port 43189',
    cwd: process.env.STAGING_APP_DIR || process.cwd(),
    url: 'http://127.0.0.1:43189/auth',
    reuseExistingServer: false,
    env: { NEXT_PUBLIC_SUPABASE_URL: cfg.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: cfg.anonKey, NEXT_TELEMETRY_DISABLED: '1' },
  },
})
