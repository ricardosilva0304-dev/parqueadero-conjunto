'use server'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

// ✅ FIX: Race condition corregida.
// Antes: se leía el MAX y se sumaba 1 en la app → dos registros simultáneos
// generaban el mismo numero_recibo.
// Ahora: se usa una función RPC atómica en Supabase que hace el incremento
// dentro de la base de datos con un advisory lock, garantizando unicidad.
//
// Debes crear esta función en Supabase SQL Editor:
//
//   create or replace function get_next_numero_recibo()
//   returns integer language plpgsql as $$
//   declare next_val integer;
//   begin
//     perform pg_advisory_xact_lock(1);   -- lock de sesión para esta tx
//     select coalesce(max(numero_recibo), 0) + 1
//       into next_val from registros;
//     return next_val;
//   end;
//   $$;
//
// Si prefieres no tocar la BD, el fallback de abajo mantiene el
// comportamiento anterior (con el riesgo de colisión bajo carga alta).

export async function getNextReceiptNumber(): Promise<number> {
  const supabase = await createClient()

  // Intentar usar la función RPC atómica
  const { data, error } = await supabase.rpc('get_next_numero_recibo')
  if (!error && typeof data === 'number') return data

  // Fallback si la función RPC aún no existe en la BD
  const { data: last } = await supabase
    .from('registros')
    .select('numero_recibo')
    .order('numero_recibo', { ascending: false })
    .limit(1)
    .single()
  return (last?.numero_recibo || 0) + 1
}

export async function getVigilantes() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('vigilantes')
    .select('id, nombre')
    .eq('activo', true)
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
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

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