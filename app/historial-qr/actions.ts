'use server'

import { createClient } from '@/lib/supabase/server'

export type FiltrosHistorialQR = {
    fecha?: string          // YYYY-MM-DD — por defecto hoy
    tipo_vehiculo?: string  // 'todos' | 'carro' | 'moto' | 'bicicleta'
    placa?: string
}

export type AccesoQR = {
    id: string
    fecha_acceso: string
    tipo_acceso: 'entrada' | 'salida'
    placa: string | null
    tipo_vehiculo: string | null
    info_snapshot: any
    codigo_qr_id: string
    // joins
    qr_tipo: 'propietario' | 'visitante' | null
    qr_arrendatario: string | null   // visitante_nombre del QR (arrendatario)
    apartamento_torre: string | null
    apartamento_numero: string | null
}

export type VehiculoEnTabla = {
    placa: string
    tipo_vehiculo: string
    nombre: string            // propietario o arrendatario
    torre: string | null
    numero: string | null
    relacion: string | null   // 'propietario' | 'arrendatario'
    entrada: AccesoQR | null
    salida: AccesoQR | null
}

export async function getHistorialQR(filtros: FiltrosHistorialQR): Promise<{
    fecha: string
    vehiculos: VehiculoEnTabla[]
    error?: 'no_auth' | 'no_admin'
}> {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { fecha: '', vehiculos: [], error: 'no_auth' }

    // Verificar rol admin
    const { data: perfil } = await supabase
        .from('perfiles').select('rol').eq('id', user.id).single()
    if (perfil?.rol !== 'admin') return { fecha: '', vehiculos: [], error: 'no_admin' }

    // Fecha en hora Colombia (UTC-5)
    const ahora = new Date()
    const fechaColombiaHoy = new Date(ahora.getTime() - 5 * 60 * 60 * 1000)
        .toISOString().split('T')[0]
    const fecha = filtros.fecha || fechaColombiaHoy
    const desde = `${fecha}T00:00:00-05:00`
    // Fin del día en hora Colombia (UTC-5)
    const hasta = `${fecha}T23:59:59-05:00`

    let query = supabase
        .from('accesos_qr')
        .select('*, codigos_qr(tipo, visitante_nombre, apartamento_torre, apartamento_numero)')
        .gte('fecha_acceso', desde)
        .lte('fecha_acceso', hasta)
        .order('fecha_acceso', { ascending: true })

    if (filtros.tipo_vehiculo && filtros.tipo_vehiculo !== 'todos') {
        query = query.eq('tipo_vehiculo', filtros.tipo_vehiculo)
    }
    if (filtros.placa?.trim()) {
        query = query.ilike('placa', `%${filtros.placa.trim()}%`)
    }

    const { data: accesos, error } = await query
    if (error) throw new Error(error.message)

    if (!accesos?.length) return { fecha, vehiculos: [] }

    // Normalizar accesos
    const accesosMapped: AccesoQR[] = accesos.map((a: any) => ({
        id: a.id,
        fecha_acceso: a.fecha_acceso,
        tipo_acceso: a.tipo_acceso,
        placa: a.placa,
        tipo_vehiculo: a.tipo_vehiculo,
        info_snapshot: a.info_snapshot,
        codigo_qr_id: a.codigo_qr_id,
        qr_tipo: a.codigos_qr?.tipo || null,
        qr_arrendatario: a.codigos_qr?.visitante_nombre || null,
        apartamento_torre: a.codigos_qr?.apartamento_torre || null,
        apartamento_numero: a.codigos_qr?.apartamento_numero || null,
    }))

    // Agrupar por placa — para cada placa, última entrada y última salida del día
    const porPlaca: Record<string, { entradas: AccesoQR[], salidas: AccesoQR[] }> = {}
    for (const a of accesosMapped) {
        const key = (a.placa || a.info_snapshot?.placa || 'SIN_PLACA').toUpperCase()
        if (!porPlaca[key]) porPlaca[key] = { entradas: [], salidas: [] }
        if (a.tipo_acceso === 'entrada') porPlaca[key].entradas.push(a)
        else porPlaca[key].salidas.push(a)
    }

    // Construir filas de tabla
    const vehiculos: VehiculoEnTabla[] = []
    for (const [placa, { entradas, salidas }] of Object.entries(porPlaca)) {
        // Tomar la última entrada y salida del día
        const entrada = entradas.length > 0 ? entradas[entradas.length - 1] : null
        const salida = salidas.length > 0 ? salidas[salidas.length - 1] : null
        const ref = entrada || salida!

        // Nombre: arrendatario si aplica, sino titular del snapshot
        const arrendatario = ref.qr_arrendatario
        const titular = ref.info_snapshot?.titular || ref.info_snapshot?.visitante_nombre || null
        const nombre = arrendatario || titular || '—'

        const relacion = arrendatario ? 'arrendatario' : (ref.qr_tipo === 'propietario' ? 'propietario' : 'visitante')

        vehiculos.push({
            placa: placa === 'SIN_PLACA' ? '—' : placa,
            tipo_vehiculo: ref.tipo_vehiculo || ref.info_snapshot?.tipo_vehiculo || '—',
            nombre,
            torre: ref.apartamento_torre,
            numero: ref.apartamento_numero,
            relacion,
            entrada,
            salida,
        })
    }

    // Ordenar: primero los que tienen entrada reciente (activos), luego los que ya salieron
    vehiculos.sort((a, b) => {
        const aActivo = a.entrada && !a.salida
        const bActivo = b.entrada && !b.salida
        if (aActivo && !bActivo) return -1
        if (!aActivo && bActivo) return 1
        const aTime = (a.entrada?.fecha_acceso || a.salida?.fecha_acceso || '')
        const bTime = (b.entrada?.fecha_acceso || b.salida?.fecha_acceso || '')
        return bTime.localeCompare(aTime)
    })

    return { fecha, vehiculos }
}