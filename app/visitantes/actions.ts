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

  // Obtener el usuario actual para guardarlo como registrado_por
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { error } = await supabase.from('registros').insert([{
    ...formData,
    estado_registro: 'activo',
    fecha_entrada: new Date().toISOString(),
    registrado_por: user.id,  // SEGURIDAD: guardar quién registró
  }])

  if (error) throw new Error(error.message)

  // Log de auditoría
  await supabase.from('audit_log').insert({
    usuario_id: user.id,
    accion: 'entrada_vehiculo',
    tabla: 'registros',
    detalle: { placa: formData.placa, tipo: formData.tipo_vehiculo, visita_a: formData.visita_a }
  })

  revalidatePath('/visitantes')
}

export async function finalizarSalida(id: string, valorTotal: number) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data, error } = await supabase
    .from('registros')
    .update({
      estado_registro: 'finalizado',
      fecha_salida: new Date().toISOString(),
      valor_cobrado: valorTotal,  // NUEVO: guardar el valor real cobrado
    })
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)

  // Log de auditoría
  await supabase.from('audit_log').insert({
    usuario_id: user.id,
    accion: 'salida_vehiculo',
    tabla: 'registros',
    registro_id: id,
    detalle: { placa: data.placa, valor_cobrado: valorTotal }
  })

  revalidatePath('/visitantes')
  return data
}