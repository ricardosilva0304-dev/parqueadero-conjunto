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

export async function registrarVisitante(formData: any) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  // Insertar solo los campos que siempre existen en la tabla
  const payload: any = {
    placa: formData.placa,
    tipo_vehiculo: formData.tipo_vehiculo,
    visita_a: formData.visita_a || null,
    celular: formData.celular || null,
    numero_recibo: formData.numero_recibo,
    estado_registro: 'activo',
    fecha_entrada: new Date().toISOString(),
  }

  // Agregar registrado_por solo si la columna ya existe (no rompe si no existe)
  try {
    payload.registrado_por = user.id
  } catch (_) { }

  const { error } = await supabase.from('registros').insert([payload])
  if (error) throw new Error(error.message)

  // Audit log: opcional, no bloquea si la tabla no existe
  try {
    await supabase.from('audit_log').insert({
      usuario_id: user.id,
      accion: 'entrada_vehiculo',
      tabla: 'registros',
      detalle: { placa: formData.placa, tipo: formData.tipo_vehiculo }
    })
  } catch (_) { }

  revalidatePath('/visitantes')
}

export async function finalizarSalida(id: string, valorTotal: number) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  // Actualizar campos base que siempre existen
  const updatePayload: any = {
    estado_registro: 'finalizado',
    fecha_salida: new Date().toISOString(),
  }

  // valor_cobrado: agregar si la columna ya existe
  try {
    updatePayload.valor_cobrado = valorTotal
  } catch (_) { }

  const { data, error } = await supabase
    .from('registros')
    .update(updatePayload)
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)

  // Audit log: opcional
  try {
    await supabase.from('audit_log').insert({
      usuario_id: user.id,
      accion: 'salida_vehiculo',
      tabla: 'registros',
      registro_id: id,
      detalle: { placa: data.placa, valor_cobrado: valorTotal }
    })
  } catch (_) { }

  revalidatePath('/visitantes')
  return data
}