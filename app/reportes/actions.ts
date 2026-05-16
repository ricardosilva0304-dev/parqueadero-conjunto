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

// ✅ FIX: Límite explícito para evitar traer miles de filas al cliente.
// Si el rango de fecha es muy amplio puede haber cientos de miles de registros.
// Se expone el límite como constante para que el cliente pueda mostrar aviso.
export const REPORTE_MAX_REGISTROS = 1000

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

export async function getReporteData(filtros: FiltrosReporte): Promise<{
    registros: any[]
    resumen: { totalRegistros: number; totalIngresos: number; carros: number; motos: number }
    truncado: boolean   // ✅ FIX: indica si se alcanzó el límite y hay más registros
    total: number
}> {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')

    // ✅ FIX: filtro sobre fecha_salida en lugar de fecha_entrada.
    // Antes: un vehículo que entró el 31 de mayo y salió el 1 de junio no
    // aparecía en el reporte del 1 de junio → discrepancias en cierre de caja.
    // Ahora: el registro se asocia al día en que realmente se cobró (salida).
    // Se excluyen registros activos (sin fecha_salida) del reporte de cobros.
    let query = supabase
        .from('registros')
        .select('*', { count: 'exact' })
        .eq('estado_registro', 'finalizado')
        .gte('fecha_salida', `${filtros.desde}T00:00:00`)
        .lte('fecha_salida', `${filtros.hasta}T23:59:59`)
        .order('fecha_salida', { ascending: false })
        .limit(REPORTE_MAX_REGISTROS)

    if (filtros.tipo_vehiculo && filtros.tipo_vehiculo !== 'todos')
        query = query.eq('tipo_vehiculo', filtros.tipo_vehiculo)
    if (filtros.placa?.trim())
        query = query.ilike('placa', `%${filtros.placa.trim()}%`)
    if (filtros.estado && filtros.estado !== 'todos')
        query = query.eq('estado_registro', filtros.estado)
    if (filtros.vigilante_id && filtros.vigilante_id !== 'todos')
        query = query.eq('vigilante_entrada_id', filtros.vigilante_id)

    const { data: registros, error, count } = await query
    if (error) throw new Error(error.message)

    const total = count ?? 0
    const truncado = total > REPORTE_MAX_REGISTROS

    if (!registros || registros.length === 0)
        return { registros: [], resumen: { totalRegistros: 0, totalIngresos: 0, carros: 0, motos: 0 }, truncado: false, total: 0 }

    // Resolver nombres de vigilantes en una sola consulta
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

    return { registros: registrosConNombre, resumen: { totalRegistros, totalIngresos, carros, motos }, truncado, total }
}