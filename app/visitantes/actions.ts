'use server'
import { createClient } from '@/lib/supabase/server'
import { requierePermiso } from '@/lib/permisos-server'
import { revalidatePath } from 'next/cache'
import { hoyCol, primerDiaMesCol, diaColAUTC } from '@/lib/utils'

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

// IMPORTANTE: no usar un fallback de "SELECT max(numero_recibo)+1" aquí.
// Ese cálculo no es atómico: si dos personas registran un ingreso al mismo
// tiempo, ambas podrían leer el mismo último número y generar un recibo
// duplicado. La función get_next_numero_recibo() en la base de datos usa una
// secuencia (recibo_numero_seq), que entrega un número distinto a cada llamada
// aunque dos personas abran el formulario a la vez; además existe un índice
// único sobre numero_recibo. Si esa RPC falla, es mejor detener el registro
// con un error claro que arriesgarse a un duplicado.
export async function getNextReceiptNumber(): Promise<number> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_next_numero_recibo')
  if (error || typeof data !== 'number') {
    throw new Error('No se pudo generar el número de recibo. Intenta de nuevo en unos segundos.')
  }
  return data
}

export async function getVigilantes() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('vigilantes').select('id, nombre, activo, turno_inicio, turno_fin, dias_turno').eq('activo', true).order('nombre')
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
    notas_internas: formData.notas_internas?.trim() || null,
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

// ── NUEVO: Editar registro activo — SOLO ADMIN ────────────────
// Corrige placa, tipo vehículo, apartamento, celular, vigilante de entrada
// y notas. Guarda los valores anteriores y nuevos en audit_log.
export async function editarRegistro(
  id: string,
  campos: {
    placa?: string
    tipo_vehiculo?: string
    visita_a?: string
    celular?: string
    vigilante_entrada_id?: string | null
    notas_internas?: string
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { supabase, user } = await requierePermiso('editar_registros')

    const { data: antes } = await supabase
      .from('registros')
      .select('placa, tipo_vehiculo, visita_a, celular, vigilante_entrada_id, notas_internas')
      .eq('id', id).single()

    const update: any = {}
    if (campos.placa !== undefined) update.placa = campos.placa?.toUpperCase().trim() || null
    if (campos.tipo_vehiculo !== undefined) update.tipo_vehiculo = campos.tipo_vehiculo
    if (campos.visita_a !== undefined) update.visita_a = campos.visita_a?.trim() || null
    if (campos.celular !== undefined) update.celular = campos.celular?.trim() || null
    if (campos.vigilante_entrada_id !== undefined) update.vigilante_entrada_id = campos.vigilante_entrada_id || null
    if (campos.notas_internas !== undefined) update.notas_internas = campos.notas_internas?.trim() || null

    const { error } = await supabase.from('registros').update(update).eq('id', id)
    if (error) throw new Error(error.message)

    try {
      await supabase.from('audit_log').insert({
        usuario_id: user.id,
        accion: 'editar_registro',
        tabla: 'registros',
        registro_id: id,
        detalle: { antes, despues: update },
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
    const { supabase, user } = await requierePermiso('eliminar_registros')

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

// ── NUEVO: Totales recaudados hoy y en el mes actual ───────────
// Mismo criterio que reportes/actions.ts: registros finalizados,
// filtrados por fecha_salida en horario de Bogotá (offset fijo
// -05:00). Reutiliza los helpers de lib/utils para no duplicar
// el cálculo de "hoy" / "inicio de mes" en Colombia.
export async function getTotalesRecaudo(): Promise<{ hoy: number; mes: number }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { hoy: 0, mes: 0 }

  const { desde: inicioHoy } = diaColAUTC(hoyCol())
  const inicioMes = `${primerDiaMesCol()}T00:00:00-05:00`
  const finAhora = new Date().toISOString()

  const { data, error } = await supabase
    .from('registros')
    .select('valor_cobrado, fecha_salida')
    .eq('estado_registro', 'finalizado')
    .gte('fecha_salida', inicioMes)
    .lte('fecha_salida', finAhora)

  if (error || !data) return { hoy: 0, mes: 0 }

  let hoy = 0, mes = 0
  for (const r of data) {
    const valor = r.valor_cobrado || 0
    mes += valor
    if (r.fecha_salida >= inicioHoy) hoy += valor
  }
  return { hoy, mes }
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