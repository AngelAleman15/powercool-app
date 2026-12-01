import { defineConfig, devices } from '@playwright/test'
import { readFileSync } from 'node:fs'
const cfg=JSON.parse(readFileSync(new URL('./.staging/config.json',import.meta.url),'utf8'))
if(new URL(cfg.url).hostname!=='127.0.0.1')throw new Error('Staging browser tests are local only')
export default defineConfig({
 testDir:'./tests/staging/browser',workers:1,fullyParallel:false,
 use:{baseURL:'http://127.0.0.1:43188',trace:'retain-on-failure'},
 projects:[{name:'desktop',use:{...devices['Desktop Chrome']}},{name:'mobile',use:{...devices['iPhone 13'],defaultBrowserType:'chromium'}}],
 webServer:{command:'npm run start -- --hostname 127.0.0.1 --port 43188',cwd:process.env.STAGING_APP_DIR||process.cwd(),url:'http://127.0.0.1:43188/auth',reuseExistingServer:false,env:{NEXT_PUBLIC_SUPABASE_URL:cfg.url,NEXT_PUBLIC_SUPABASE_ANON_KEY:cfg.anonKey,NEXT_TELEMETRY_DISABLED:'1'}},
})
