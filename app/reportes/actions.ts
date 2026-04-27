'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export type FiltrosReporte = {
    desde: string
    hasta: string
    tipo_vehiculo?: string
    placa?: string
    estado?: string
    vigilante_id?: string
}

export async function getVigilantes() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []

    const { data } = await supabase
        .from('vigilantes')
        .select('id, nombre')
        .eq('activo', true)
        .order('nombre')

    return data || []
}

export async function getReporteData(filtros: FiltrosReporte) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')

    let query = supabase
        .from('registros')
        .select('*')
        .gte('fecha_entrada', `${filtros.desde}T00:00:00`)
        .lte('fecha_entrada', `${filtros.hasta}T23:59:59`)
        .order('fecha_entrada', { ascending: false })

    if (filtros.tipo_vehiculo && filtros.tipo_vehiculo !== 'todos')
        query = query.eq('tipo_vehiculo', filtros.tipo_vehiculo)
    if (filtros.placa?.trim())
        query = query.ilike('placa', `%${filtros.placa.trim()}%`)
    if (filtros.estado && filtros.estado !== 'todos')
        query = query.eq('estado_registro', filtros.estado)
    if (filtros.vigilante_id && filtros.vigilante_id !== 'todos')
        query = query.eq('vigilante_entrada_id', filtros.vigilante_id)

    const { data: registros, error } = await query
    if (error) throw new Error(error.message)

    if (!registros || registros.length === 0)
        return { registros: [], resumen: { totalRegistros: 0, totalIngresos: 0, carros: 0, motos: 0 } }

    // Resolver todos los IDs de vigilantes en una sola consulta
    const vigilanteIds = [...new Set([
        ...registros.map(r => r.registrado_por),
        ...registros.map(r => r.vigilante_entrada_id),
        ...registros.map(r => r.vigilante_salida_id),
    ].filter(Boolean))]

    let vigilantesMap: Record<string, string> = {}
    if (vigilanteIds.length > 0) {
        const { data: perfilesData } = await supabase
            .from('vigilantes').select('id, nombre').in('id', vigilanteIds)
        if (perfilesData)
            vigilantesMap = Object.fromEntries(perfilesData.map(p => [p.id, p.nombre]))
    }

    const registrosConNombre = registros.map(r => ({
        ...r,
        perfiles: r.registrado_por ? { nombre: vigilantesMap[r.registrado_por] || '—' } : null,
        vigilante_entrada_nombre: r.vigilante_entrada_id ? (vigilantesMap[r.vigilante_entrada_id] || '—') : null,
        vigilante_salida_nombre: r.vigilante_salida_id ? (vigilantesMap[r.vigilante_salida_id] || '—') : null,
    }))

    const totalRegistros = registrosConNombre.length
    const totalIngresos = registrosConNombre.reduce((sum, r) => sum + (r.valor_cobrado || 0), 0)
    const carros = registrosConNombre.filter(r => r.tipo_vehiculo?.toLowerCase() === 'carro').length
    const motos = registrosConNombre.filter(r => r.tipo_vehiculo?.toLowerCase() === 'moto').length

    return { registros: registrosConNombre, resumen: { totalRegistros, totalIngresos, carros, motos } }
}