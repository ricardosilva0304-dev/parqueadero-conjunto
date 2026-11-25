// Comprobación de permisos en el servidor (Configuración → Permisos).
// El admin siempre puede; el vigilante solo si el admin activó ese permiso.
import { createClient } from '@/lib/supabase/server'
import { normalizarPermisos, type ClavePermiso } from '@/lib/config'

export async function requierePermiso(clave: ClavePermiso) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data: perfil } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol === 'admin') return { supabase, user, esAdmin: true }

  const { data: cfg } = await supabase.from('configuracion').select('permisos').eq('id', 1).maybeSingle()
  if (!normalizarPermisos(cfg?.permisos)[clave]) {
    throw new Error('No tienes permiso para esta acción. Pídele al administrador que la active en Configuración → Permisos.')
  }
  return { supabase, user, esAdmin: false }
}
