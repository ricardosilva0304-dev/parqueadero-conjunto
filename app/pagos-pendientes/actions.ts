'use server'

import { createClient } from '@/lib/supabase/server'
import { requierePermiso } from '@/lib/permisos-server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'

// Antes esta sección era exclusiva de admin. Ahora cualquier usuario
// autenticado (vigilante o admin) puede ver y resolver pagos pendientes,
// ya que son ellos quienes reciben el pago en portería cuando el
// residente/visitante finalmente cancela.
async function getAuthUser() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')
    return { supabase, user }
}

export async function getPagosPendientes() {
    const { supabase } = await getAuthUser()

    const { data, error } = await supabase
        .from('registros')
        .select('*')
        .eq('estado_registro', 'finalizado')
        .eq('estado_pago', 'pendiente')
        .order('fecha_salida', { ascending: false })

    if (error) throw new Error(error.message)

    const ids = [...new Set([
        ...(data || []).map(r => r.registrado_por),
        ...(data || []).map(r => r.vigilante_entrada_id),
        ...(data || []).map(r => r.vigilante_salida_id),
    ].filter(Boolean))]
    let vigilantesMap: Record<string, string> = {}
    if (ids.length > 0) {
        const { data: perfiles } = await supabase.from('vigilantes').select('id, nombre').in('id', ids)
        if (perfiles) vigilantesMap = Object.fromEntries(perfiles.map(p => [p.id, p.nombre]))
    }

    return (data || []).map(r => ({
        ...r,
        vigilante_nombre: r.registrado_por ? vigilantesMap[r.registrado_por] || '—' : '—',
        vigilante_entrada_nombre: r.vigilante_entrada_id ? vigilantesMap[r.vigilante_entrada_id] || '—' : null,
        vigilante_salida_nombre: r.vigilante_salida_id ? vigilantesMap[r.vigilante_salida_id] || '—' : null,
    }))
}

export async function marcarComoPagado(id: string) {
    const { supabase, user } = await requierePermiso('marcar_pagado')

    // Obtener datos del registro antes de actualizar para incluirlos en el log
    const { data: registro } = await supabase
        .from('registros')
        .select('placa, valor_cobrado, motivo_pendiente')
        .eq('id', id)
        .single()

    const { error } = await supabase
        .from('registros')
        .update({
            estado_pago: 'pagado',
            pagado_en: new Date().toISOString(),
        })
        .eq('id', id)

    if (error) throw new Error(error.message)

    // ✅ FIX: Audit log agregado — antes esta acción no dejaba ningún rastro
    try {
        await supabase.from('audit_log').insert({
            usuario_id: user.id,
            accion: 'marcar_pago_pagado',
            tabla: 'registros',
            registro_id: id,
            detalle: {
                placa: registro?.placa,
                valor_cobrado: registro?.valor_cobrado,
                motivo_pendiente_anterior: registro?.motivo_pendiente,
            },
        })
    } catch (_) { }

    revalidatePath('/pagos-pendientes')
}