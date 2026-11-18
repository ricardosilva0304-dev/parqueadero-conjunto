'use server'

import { createClient } from '@/lib/supabase/server'

async function verificarAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data: perfil } = await supabase
    .from('perfiles').select('rol, nombre').eq('id', user.id).single()

  if (perfil?.rol !== 'admin') throw new Error('Solo el administrador puede enviar avisos')
  return { supabase, user, nombre: perfil.nombre as string }
}

/** El admin envía un aviso. Los vigilantes (o todos) lo reciben en tiempo real vía Supabase Realtime. */
export async function enviarNotificacion(input: {
  mensaje: string
  prioridad: 'normal' | 'urgente'
  destinatario: 'vigilante' | 'todos'
}): Promise<{ error?: string }> {
  try {
    const { supabase, user, nombre } = await verificarAdmin()

    const mensaje = input.mensaje?.trim()
    if (!mensaje) return { error: 'Escribe un mensaje.' }
    if (mensaje.length > 500) return { error: 'El mensaje no puede pasar de 500 caracteres.' }
    const prioridad = input.prioridad === 'urgente' ? 'urgente' : 'normal'
    const destinatario = input.destinatario === 'todos' ? 'todos' : 'vigilante'

    const { data, error } = await supabase
      .from('notificaciones')
      .insert({ mensaje, prioridad, destinatario, creado_por: user.id, creado_por_nombre: nombre })
      .select('id')
      .single()
    if (error) return { error: error.message }

    await supabase.from('audit_log').insert({
      usuario_id: user.id,
      accion: 'enviar_notificacion',
      tabla: 'notificaciones',
      registro_id: data?.id,
      detalle: { prioridad, destinatario },
    })
    return {}
  } catch (err: any) {
    return { error: err.message ?? 'No se pudo enviar el aviso' }
  }
}

export async function eliminarNotificacion(id: string): Promise<{ error?: string }> {
  try {
    const { supabase, user } = await verificarAdmin()
    const { error } = await supabase.from('notificaciones').delete().eq('id', id)
    if (error) return { error: error.message }

    await supabase.from('audit_log').insert({
      usuario_id: user.id,
      accion: 'eliminar_notificacion',
      tabla: 'notificaciones',
      registro_id: id,
    })
    return {}
  } catch (err: any) {
    return { error: err.message ?? 'No se pudo eliminar el aviso' }
  }
}
