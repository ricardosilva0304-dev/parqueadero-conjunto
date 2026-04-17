'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export type FiltrosReporte = {
    desde: string
    hasta: string
    tipo_vehiculo?: string
    placa?: string
    estado?: string
}

export async function getReporteData(filtros: FiltrosReporte) {
    const supabase = await createClient()

    // Verificar autenticación
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')

    let query = supabase
        .from('registros')
        .select('*, perfiles(nombre)')
        .gte('fecha_entrada', `${filtros.desde}T00:00:00`)
        .lte('fecha_entrada', `${filtros.hasta}T23:59:59`)
        .order('fecha_entrada', { ascending: false })

    if (filtros.tipo_vehiculo && filtros.tipo_vehiculo !== 'todos') {
        query = query.eq('tipo_vehiculo', filtros.tipo_vehiculo)
    }
    if (filtros.placa) {
        query = query.ilike('placa', `%${filtros.placa}%`)
    }
    if (filtros.estado && filtros.estado !== 'todos') {
        query = query.eq('estado_registro', filtros.estado)
    }

    const { data, error } = await query

    if (error) throw new Error(error.message)

    // Calcular resumen
    const totalRegistros = data?.length || 0
    const totalIngresos = data?.reduce((sum, r) => sum + (r.valor_cobrado || 0), 0) || 0
    const carros = data?.filter(r => r.tipo_vehiculo?.toLowerCase() === 'carro').length || 0
    const motos = data?.filter(r => r.tipo_vehiculo?.toLowerCase() === 'moto').length || 0

    return {
        registros: data || [],
        resumen: { totalRegistros, totalIngresos, carros, motos }
    }
}