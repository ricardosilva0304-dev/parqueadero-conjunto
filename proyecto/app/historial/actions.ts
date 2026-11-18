'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { HISTORIAL_PAGE_SIZE } from '@/lib/constants'

export type FiltrosHistorial = {
    desde?: string
    hasta?: string
    placa?: string
    tipo_vehiculo?: string
    estado_pago?: string
    vigilante_id?: string
    pagina?: number
    /** Si es true, trae TODOS los registros del rango sin paginación (máx. 500).
     *  Úsalo solo para la vista de 7 días donde necesitamos agrupar por día. */
    sinPaginar?: boolean
}

export async function getHistorial(filtros: FiltrosHistorial): Promise<{
    registros: any[]
    total: number
    pagina: number
    totalPaginas: number
}> {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')

    const pagina = Math.max(1, filtros.pagina ?? 1)

    let query = supabase
        .from('registros')
        .select('*', { count: 'exact' })
        .eq('estado_registro', 'finalizado')
        .order('fecha_salida', { ascending: false })

    // Paginación: si sinPaginar=true traemos hasta 500 (cubre 7 días holgadamente)
    if (filtros.sinPaginar) {
        query = query.limit(1000)
    } else {
        const desde = (pagina - 1) * HISTORIAL_PAGE_SIZE
        const hasta = desde + HISTORIAL_PAGE_SIZE - 1
        query = query.range(desde, hasta)
    }

    if (filtros.desde) query = query.gte('fecha_salida', `${filtros.desde}T00:00:00-05:00`)
    if (filtros.hasta) query = query.lte('fecha_salida', `${filtros.hasta}T23:59:59-05:00`)
    if (filtros.placa?.trim()) query = query.ilike('placa', `%${filtros.placa.trim()}%`)
    if (filtros.tipo_vehiculo && filtros.tipo_vehiculo !== 'todos') query = query.eq('tipo_vehiculo', filtros.tipo_vehiculo)
    if (filtros.estado_pago && filtros.estado_pago !== 'todos') query = query.eq('estado_pago', filtros.estado_pago)
    if (filtros.vigilante_id && filtros.vigilante_id !== 'todos') query = query.eq('vigilante_entrada_id', filtros.vigilante_id)

    const { data: registros, error, count } = await query
    if (error) throw new Error(error.message)

    const total = count ?? 0
    const totalPaginas = filtros.sinPaginar ? 1 : Math.ceil(total / HISTORIAL_PAGE_SIZE)

    if (!registros?.length) return { registros: [], total, pagina, totalPaginas }

    // Resolver nombres de vigilantes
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

    return {
        registros: registros.map(r => ({
            ...r,
            vigilante_nombre: r.registrado_por ? vigMap[r.registrado_por] || '—' : '—',
            vigilante_entrada_nombre: r.vigilante_entrada_id ? vigMap[r.vigilante_entrada_id] || '—' : null,
            vigilante_salida_nombre: r.vigilante_salida_id ? vigMap[r.vigilante_salida_id] || '—' : null,
        })),
        total,
        pagina,
        totalPaginas,
    }
}

export async function getVigilantesHistorial() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data } = await supabase.from('vigilantes').select('id, nombre').eq('activo', true).order('nombre')
    return data || []
}