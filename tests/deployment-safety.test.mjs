import test from 'node:test'
import assert from 'node:assert/strict'
import { validateDeploymentTarget } from '../lib/deploymentSafety.ts'

test('Vercel preview cannot silently use the known production Supabase project', () => {
  assert.throws(() => validateDeploymentTarget('preview', 'https://iqzhfkdesvqlevlyqtjx.supabase.co'))
  assert.doesNotThrow(() => validateDeploymentTarget('production', 'https://iqzhfkdesvqlevlyqtjx.supabase.co'))
  assert.doesNotThrow(() => validateDeploymentTarget('preview', 'http://127.0.0.1:55421'))
  assert.doesNotThrow(() => validateDeploymentTarget('preview', 'https://isolated-staging.supabase.co'))
})
