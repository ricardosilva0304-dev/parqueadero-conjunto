'use server'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

export async function getNextReceiptNumber() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('registros')
    .select('numero_recibo')
    .order('numero_recibo', { ascending: false })
    .limit(1)
    .single()
  return (data?.numero_recibo || 0) + 1
}

// Nueva: obtener lista de vigilantes para los selects
export async function getVigilantes() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('perfiles')
    .select('id, nombre')
    .eq('rol', 'vigilante')
    .order('nombre')
  return data || []
}

export async function registrarVisitante(formData: any) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const payload: any = {
    placa: (formData.placa as string)?.toUpperCase().trim(),
    tipo_vehiculo: formData.tipo_vehiculo?.toLowerCase(),
    visita_a: formData.visita_a || null,
    celular: formData.celular || null,
    numero_recibo: formData.numero_recibo,
    estado_registro: 'activo',
    fecha_entrada: new Date().toISOString(),
    registrado_por: user.id,
    vigilante_entrada_id: formData.vigilante_entrada_id || null,   // ← nuevo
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
  vigilanteSalidaId?: string        // ← nuevo
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const updatePayload: any = {
    estado_registro: 'finalizado',
    fecha_salida: new Date().toISOString(),
    valor_cobrado: valorTotal,
    estado_pago: estadoPago,
    motivo_pendiente: estadoPago === 'pendiente' ? (motivoPendiente || null) : null,
    vigilante_salida_id: vigilanteSalidaId || null,   // ← nuevo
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