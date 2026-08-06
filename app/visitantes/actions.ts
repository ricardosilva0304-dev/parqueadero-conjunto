'use server'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

async function getAuthUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')
  return { supabase, user }
}

async function verificarAdmin() {
  const { supabase, user } = await getAuthUser()
  const { data: perfil } = await supabase
    .from('perfiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'admin') throw new Error('Solo la administradora puede realizar esta acción.')
  return { supabase, user }
}

// Admin o vigilante: ambos pueden corregir los datos operativos de un
// registro (placa, torre/apto, tipo de vehículo, hora de entrada,
// vigilante). Solo el admin puede tocar celular/notas o eliminar.
async function verificarAdminOVigilante() {
  const { supabase, user } = await getAuthUser()
  const { data: perfil } = await supabase
    .from('perfiles').select('rol').eq('id', user.id).single()
  if (!perfil || !['admin', 'vigilante'].includes(perfil.rol)) {
    throw new Error('No tienes permisos para editar registros.')
  }
  return { supabase, user, rol: perfil.rol as 'admin' | 'vigilante' }
}

export async function getNextReceiptNumber(): Promise<number> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_next_numero_recibo')
  if (!error && typeof data === 'number') return data
  const { data: last } = await supabase
    .from('registros').select('numero_recibo')
    .order('numero_recibo', { ascending: false }).limit(1).single()
  return (last?.numero_recibo || 0) + 1
}

export async function getVigilantes() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('vigilantes').select('id, nombre').eq('activo', true).order('nombre')
  return data || []
}

export async function registrarVisitante(formData: any) {
  const { supabase, user } = await getAuthUser()
  const payload: any = {
    placa: (formData.placa as string)?.toUpperCase().trim() || null,
    tipo_vehiculo: formData.tipo_vehiculo?.toLowerCase(),
    visita_a: formData.visita_a || null,
    celular: formData.celular || null,
    numero_recibo: formData.numero_recibo,
    estado_registro: 'activo',
    fecha_entrada: new Date().toISOString(),
    registrado_por: user.id,
    vigilante_entrada_id: formData.vigilante_entrada_id || null,
  }
  const { error } = await supabase.from('registros').insert([payload])
  if (error) throw new Error(error.message)
  try {
    await supabase.from('audit_log').insert({
      usuario_id: user.id, accion: 'entrada_vehiculo', tabla: 'registros',
      detalle: { placa: formData.placa, tipo: formData.tipo_vehiculo }
    })
  } catch (_) { }
  revalidatePath('/visitantes')
}

export async function finalizarSalida(
  id: string,
  valorTotal: number,
  estadoPago: 'pagado' | 'pendiente' = 'pagado',
  motivoPendiente?: string,
  vigilanteSalidaId?: string
) {
  const { supabase, user } = await getAuthUser()
  const updatePayload: any = {
    estado_registro: 'finalizado',
    fecha_salida: new Date().toISOString(),
    valor_cobrado: valorTotal,
    estado_pago: estadoPago,
    motivo_pendiente: estadoPago === 'pendiente' ? (motivoPendiente || null) : null,
    vigilante_salida_id: vigilanteSalidaId || null,
  }
  const { data, error } = await supabase
    .from('registros').update(updatePayload).eq('id', id).select().single()
  if (error) throw new Error(error.message)
  try {
    await supabase.from('audit_log').insert({
      usuario_id: user.id, accion: 'salida_vehiculo', tabla: 'registros',
      registro_id: id,
      detalle: { placa: data.placa, valor_cobrado: valorTotal, estado_pago: estadoPago }
    })
  } catch (_) { }
  revalidatePath('/visitantes')
  revalidatePath('/pagos-pendientes')
  return data
}

// ── NUEVO: Editar registro activo — ADMIN o VIGILANTE ─────────
// Corrige placa, tipo vehículo, torre/apto, hora de entrada y
// vigilante de entrada. Celular y notas internas quedan reservados
// a la administradora. Eliminar sigue siendo exclusivo de admin
// (ver eliminarRegistroAdmin). Guarda antes/después en audit_log.
export async function editarRegistro(
  id: string,
  campos: {
    placa?: string
    tipo_vehiculo?: string
    visita_a?: string
    fecha_entrada?: string
    celular?: string
    vigilante_entrada_id?: string | null
    notas_internas?: string
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { supabase, user, rol } = await verificarAdminOVigilante()

    const { data: antes } = await supabase
      .from('registros')
      .select('placa, tipo_vehiculo, visita_a, celular, fecha_entrada, vigilante_entrada_id, notas_internas')
      .eq('id', id).single()

    const update: any = {}
    if (campos.placa !== undefined) update.placa = campos.placa?.toUpperCase().trim() || null
    if (campos.tipo_vehiculo !== undefined) update.tipo_vehiculo = campos.tipo_vehiculo
    if (campos.visita_a !== undefined) update.visita_a = campos.visita_a?.trim() || null
    if (campos.vigilante_entrada_id !== undefined) update.vigilante_entrada_id = campos.vigilante_entrada_id || null

    if (campos.fecha_entrada !== undefined && campos.fecha_entrada) {
      const fecha = new Date(campos.fecha_entrada)
      if (isNaN(fecha.getTime())) throw new Error('La hora de entrada no es válida.')
      if (fecha.getTime() > Date.now() + 5 * 60 * 1000) {
        throw new Error('La hora de entrada no puede ser en el futuro.')
      }
      update.fecha_entrada = fecha.toISOString()
    }

    // Solo la administradora puede tocar celular y notas internas.
    if (rol === 'admin') {
      if (campos.celular !== undefined) update.celular = campos.celular?.trim() || null
      if (campos.notas_internas !== undefined) update.notas_internas = campos.notas_internas?.trim() || null
    }

    if (Object.keys(update).length === 0) {
      return { ok: false, error: 'No hay cambios para guardar.' }
    }

    const { error } = await supabase.from('registros').update(update).eq('id', id)
    if (error) throw new Error(error.message)

    try {
      await supabase.from('audit_log').insert({
        usuario_id: user.id,
        accion: 'editar_registro',
        tabla: 'registros',
        registro_id: id,
        detalle: { rol_editor: rol, antes, despues: update },
      })
    } catch (_) { }

    revalidatePath('/visitantes')
    revalidatePath('/historial')
    return { ok: true }
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
}

// ── NUEVO: Eliminar registro — SOLO ADMIN ─────────────────────
// Para errores del vigilante o fallas del sistema.
// Funciona tanto para registros activos como finalizados.
// Guarda todos los datos del registro en audit_log antes de borrar.
export async function eliminarRegistroAdmin(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { supabase, user } = await verificarAdmin()

    const { data: reg } = await supabase
      .from('registros')
      .select('placa, tipo_vehiculo, visita_a, celular, numero_recibo, fecha_entrada, fecha_salida, estado_registro, valor_cobrado, vigilante_entrada_id')
      .eq('id', id).single()

    if (!reg) return { ok: false, error: 'Registro no encontrado.' }

    const { error } = await supabase.from('registros').delete().eq('id', id)
    if (error) throw new Error(error.message)

    try {
      await supabase.from('audit_log').insert({
        usuario_id: user.id,
        accion: 'eliminar_registro_admin',
        tabla: 'registros',
        registro_id: id,
        detalle: reg,
      })
    } catch (_) { }

    revalidatePath('/visitantes')
    revalidatePath('/historial')
    revalidatePath('/pagos-pendientes')
    return { ok: true }
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
}

// ── NUEVO: Rol del usuario actual ─────────────────────────────
export async function getRolUsuario(): Promise<'admin' | 'vigilante' | null> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return null
    const { data } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
    return (data?.rol as 'admin' | 'vigilante') ?? null
  } catch { return null }
}