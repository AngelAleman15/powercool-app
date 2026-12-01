const PRODUCTION_PROJECT_HOST = 'iqzhfkdesvqlevlyqtjx.supabase.co'

export function validateDeploymentTarget(environment?: string, supabaseUrl?: string) {
  if (environment !== 'preview' || !supabaseUrl) return
  if (new URL(supabaseUrl).hostname === PRODUCTION_PROJECT_HOST) {
    throw new Error('El preview requiere Supabase staging aislado; no se permite apuntar al proyecto de producción.')
  }
}
