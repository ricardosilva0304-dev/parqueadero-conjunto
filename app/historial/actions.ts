'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export type FiltrosHistorial = {
    desde?: string
    hasta?: string
    placa?: string
    tipo_vehiculo?: string
    estado_pago?: string
    vigilante_id?: string
}

export async function getHistorial(filtros: FiltrosHistorial) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')

    let query = supabase
        .from('registros')
        .select('*')
        .eq('estado_registro', 'finalizado')
        .order('fecha_salida', { ascending: false })
        .limit(200)

    if (filtros.desde) query = query.gte('fecha_entrada', `${filtros.desde}T00:00:00`)
    if (filtros.hasta) query = query.lte('fecha_entrada', `${filtros.hasta}T23:59:59`)
    if (filtros.placa?.trim()) query = query.ilike('placa', `%${filtros.placa.trim()}%`)
    if (filtros.tipo_vehiculo && filtros.tipo_vehiculo !== 'todos') query = query.eq('tipo_vehiculo', filtros.tipo_vehiculo)
    if (filtros.estado_pago && filtros.estado_pago !== 'todos') query = query.eq('estado_pago', filtros.estado_pago)
    if (filtros.vigilante_id && filtros.vigilante_id !== 'todos') query = query.eq('vigilante_entrada_id', filtros.vigilante_id)

    const { data: registros, error } = await query
    if (error) throw new Error(error.message)
    if (!registros?.length) return []

    // Traer nombres de vigilantes por separado
    const ids = [...new Set([
        ...registros.map(r => r.registrado_por),
        ...registros.map(r => r.vigilante_entrada_id),
        ...registros.map(r => r.vigilante_salida_id),
    ].filter(Boolean))]
    let vigMap: Record<string, string> = {}
    if (ids.length) {
        const { data: vigs } = await supabase.from('vigilantes').select('id, nombre').in('id', ids)
        if (vigs) vigMap = Object.fromEntries(vigs.map(v => [v.id, v.nombre]))
    }

    return registros.map(r => ({
        ...r,
        vigilante_nombre: r.registrado_por ? vigMap[r.registrado_por] || '—' : '—',
        vigilante_entrada_nombre: r.vigilante_entrada_id ? vigMap[r.vigilante_entrada_id] || '—' : null,
        vigilante_salida_nombre: r.vigilante_salida_id ? vigMap[r.vigilante_salida_id] || '—' : null,
    }))
}

export async function getVigilantesHistorial() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data } = await supabase.from('vigilantes').select('id, nombre').eq('activo', true).order('nombre')
    return data || []
}