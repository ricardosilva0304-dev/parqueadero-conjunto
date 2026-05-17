'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { REPORTE_MAX_REGISTROS } from '@/lib/constants'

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
        .from('vigilantes').select('id, nombre').eq('activo', true).order('nombre')
    return data || []
}

export async function getReporteData(filtros: FiltrosReporte): Promise<{
    registros: any[]
    resumen: { totalRegistros: number; totalIngresos: number; carros: number; motos: number }
    truncado: boolean
    total: number
    esAdmin: boolean
}> {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')

    // Detectar si es admin para que la página sepa si mostrar el botón eliminar
    const { data: perfil } = await supabase
        .from('perfiles').select('rol').eq('id', user.id).single()
    const esAdmin = perfil?.rol === 'admin'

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
        return { registros: [], resumen: { totalRegistros: 0, totalIngresos: 0, carros: 0, motos: 0 }, truncado: false, total: 0, esAdmin }

    const vigilanteIds = [...new Set([
        ...registros.map((r: any) => r.registrado_por),
        ...registros.map((r: any) => r.vigilante_entrada_id),
        ...registros.map((r: any) => r.vigilante_salida_id),
    ].filter(Boolean))]

    let vigilantesMap: Record<string, string> = {}
    if (vigilanteIds.length > 0) {
        const { data: perfilesData } = await supabase
            .from('vigilantes').select('id, nombre').in('id', vigilanteIds)
        if (perfilesData)
            vigilantesMap = Object.fromEntries(perfilesData.map((p: any) => [p.id, p.nombre]))
    }

    const registrosConNombre = registros.map((r: any) => ({
        ...r,
        perfiles: r.registrado_por ? { nombre: vigilantesMap[r.registrado_por] || '—' } : null,
        vigilante_entrada_nombre: r.vigilante_entrada_id ? (vigilantesMap[r.vigilante_entrada_id] || '—') : null,
        vigilante_salida_nombre: r.vigilante_salida_id ? (vigilantesMap[r.vigilante_salida_id] || '—') : null,
    }))

    const totalRegistros = registrosConNombre.length
    const totalIngresos = registrosConNombre.reduce((sum: number, r: any) => sum + (r.valor_cobrado || 0), 0)
    const carros = registrosConNombre.filter((r: any) => r.tipo_vehiculo?.toLowerCase() === 'carro').length
    const motos = registrosConNombre.filter((r: any) => r.tipo_vehiculo?.toLowerCase() === 'moto').length

    return { registros: registrosConNombre, resumen: { totalRegistros, totalIngresos, carros, motos }, truncado, total, esAdmin }
}

// ✅ NUEVO: Eliminar registro — SOLO administradora.
// - Verifica rol admin en el servidor (no se puede burlar desde el cliente)
// - Lee los datos del registro ANTES de borrar para guardarlos en audit_log
// - Al eliminar, el resumen del día/mes se recalcula solo porque
//   getReporteData siempre consulta en vivo desde la BD
export async function eliminarRegistro(id: string): Promise<{ ok: boolean; error?: string }> {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: 'No autenticado' }

    const { data: perfil } = await supabase
        .from('perfiles').select('rol').eq('id', user.id).single()
    if (perfil?.rol !== 'admin')
        return { ok: false, error: 'Solo la administradora puede eliminar registros.' }

    // Leer datos antes de borrar para el audit log
    const { data: reg, error: readErr } = await supabase
        .from('registros')
        .select('placa, tipo_vehiculo, valor_cobrado, numero_recibo, fecha_entrada, fecha_salida, visita_a')
        .eq('id', id)
        .single()

    if (readErr || !reg) return { ok: false, error: 'Registro no encontrado.' }

    const { error: delErr } = await supabase.from('registros').delete().eq('id', id)
    if (delErr) return { ok: false, error: delErr.message }

    try {
        await supabase.from('audit_log').insert({
            usuario_id: user.id,
            accion: 'eliminar_registro',
            tabla: 'registros',
            registro_id: id,
            detalle: {
                placa: reg.placa,
                tipo_vehiculo: reg.tipo_vehiculo,
                valor_cobrado: reg.valor_cobrado,
                numero_recibo: reg.numero_recibo,
                fecha_entrada: reg.fecha_entrada,
                fecha_salida: reg.fecha_salida,
                visita_a: reg.visita_a,
            },
        })
    } catch (_) { }

    revalidatePath('/reportes')
    revalidatePath('/historial')
    return { ok: true }
}