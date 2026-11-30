import { spawnSync } from 'node:child_process'
import { mkdirSync, openSync, closeSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const action = process.argv[2]
const exclusions = 'studio,postgres-meta,logflare,vector,supavisor,edge-runtime,imgproxy,storage-api,realtime'
const commands = { start: ['start', '--exclude', exclusions], reset: ['db', 'reset', '--yes'], stop: ['stop'], status: ['status', '--output', 'json'] }
if (!Object.hasOwn(commands, action)) throw new Error('Use start, reset, stop or status. Remote targets are never accepted.')
mkdirSync('.local-tools', { recursive: true })
let executable, args
if (process.platform === 'win32' && existsSync('.local-tools/supabase')) {
  const cwd = resolve('.').replaceAll('\\', '/').replace(/^([A-Za-z]):/, (_, drive) => '/mnt/' + drive.toLowerCase())
  executable = 'wsl.exe'
  args = ['-d', 'Ubuntu-24.04', '-u', 'root', '--', cwd + '/.local-tools/supabase', ...commands[action], '--workdir', cwd]
} else {
  executable = process.execPath
  args = [resolve('node_modules/supabase/dist/supabase.js'), ...commands[action]]
}
const log = action === 'status' ? '.local-tools/status.json' : '.local-tools/' + action + '.log'
const fd = openSync(log, 'w'), err = openSync('.local-tools/' + action + '-errors.log', 'w')
const result = spawnSync(executable, args, { stdio: ['ignore', fd, err], env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' } })
closeSync(fd); closeSync(err)
if (result.error || result.status !== 0) throw new Error('Local staging ' + action + ' failed. Inspect ignored logs under .local-tools; do not publish credentials.')
if (action === 'status') {
  const status = JSON.parse(readFileSync(log, 'utf8').replace(/^\uFEFF/, ''))
  writeFileSync('.local-tools/ports.json', JSON.stringify({ api: status.API_URL, mail: status.MAILPIT_URL }, null, 2) + '\n')
}
console.log('Local staging ' + action + ' completed. Credentials remain ignored.')
