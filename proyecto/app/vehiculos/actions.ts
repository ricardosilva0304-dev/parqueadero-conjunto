'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { randomBytes } from 'crypto'

// ✅ FIX: verificarAdmin ahora devuelve también { user } para poder
// usarlo en audit_log. Antes sólo devolvía supabase y el user se perdía.
async function verificarAdmin() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('No autenticado')
    const { data } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
    if (data?.rol !== 'admin') throw new Error('Solo el administrador puede modificar vehículos.')
    return { supabase, user }
}

async function auditLog(supabase: any, payload: object) {
    try { await supabase.from('audit_log').insert(payload) } catch (_) { }
}

async function getUser() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('No autenticado')
    return { supabase, user }
}

export type VehiculoPayload = {
    id?: string
    torre: string
    numero: string
    placa: string
    descripcion?: string
    tipo_vehiculo: string
    relacion: string
}

// ════════════════════════════════════════════════════════════════
// El código QR de cada vehículo se genera y se borra automáticamente:
// se crea apenas se registra el vehículo, y se elimina en cascada
// (a nivel de base de datos) apenas se elimina el vehículo. No hay
// gestión manual de QR — no se puede crear, ver aparte, ni desactivar.
// ════════════════════════════════════════════════════════════════

export async function guardarVehiculo(payload: VehiculoPayload) {
    const { supabase, user } = await verificarAdmin()

    const data = {
        torre: payload.torre,
        numero: payload.numero,
        placa: payload.placa.toUpperCase().trim(),
        descripcion: payload.descripcion?.trim() || null,
        tipo_vehiculo: payload.tipo_vehiculo,
        relacion: payload.relacion,
        updated_at: new Date().toISOString(),
    }

    if (payload.id) {
        const { error } = await supabase
            .from('vehiculos_residentes')
            .update(data)
            .eq('id', payload.id)
        if (error) throw new Error(error.message)

        // Mantener el QR sincronizado con los datos del vehículo
        // (torre/número/placa/tipo pueden haber cambiado).
        await supabase.from('codigos_qr').update({
            apartamento_torre: data.torre,
            apartamento_numero: data.numero,
            placa: data.placa,
            tipo_vehiculo: data.tipo_vehiculo,
            updated_at: new Date().toISOString(),
        }).eq('vehiculo_id', payload.id)

        try {
            await supabase.from('audit_log').insert({
                usuario_id: user.id,
                accion: 'editar_vehiculo',
                tabla: 'vehiculos_residentes',
                registro_id: payload.id,
                detalle: { placa: data.placa, tipo_vehiculo: data.tipo_vehiculo, torre: data.torre, numero: data.numero },
            })
        } catch (_) { }
    } else {
        const { data: inserted, error } = await supabase
            .from('vehiculos_residentes')
            .insert({ ...data, activo: true })
            .select('id')
            .single()
        if (error) throw new Error(error.message)

        // Generar el QR de una vez, automáticamente.
        const codigo = randomBytes(24).toString('hex')
        const { error: qrError } = await supabase.from('codigos_qr').insert({
            codigo, tipo: 'propietario',
            apartamento_torre: data.torre, apartamento_numero: data.numero,
            vehiculo_id: inserted.id, placa: data.placa, tipo_vehiculo: data.tipo_vehiculo,
            generado_por: user.id, activo: true,
        })
        if (qrError) throw new Error(`Vehículo creado, pero no se pudo generar su QR: ${qrError.message}`)

        try {
            await supabase.from('audit_log').insert({
                usuario_id: user.id,
                accion: 'crear_vehiculo',
                tabla: 'vehiculos_residentes',
                registro_id: inserted?.id,
                detalle: { placa: data.placa, tipo_vehiculo: data.tipo_vehiculo, torre: data.torre, numero: data.numero },
            })
        } catch (_) { }
    }

    revalidatePath('/vehiculos')
}

export async function eliminarVehiculo(id: string) {
    const { supabase, user } = await verificarAdmin()

    // Capturar datos antes de borrar para incluirlos en el log
    const { data: vehiculo } = await supabase
        .from('vehiculos_residentes')
        .select('placa, tipo_vehiculo, torre, numero')
        .eq('id', id)
        .single()

    // Al borrar el vehículo, su QR se borra solo (ON DELETE CASCADE).
    const { error } = await supabase
        .from('vehiculos_residentes')
        .delete()
        .eq('id', id)
    if (error) throw new Error(error.message)

    try {
        await supabase.from('audit_log').insert({
            usuario_id: user.id,
            accion: 'eliminar_vehiculo',
            tabla: 'vehiculos_residentes',
            registro_id: id,
            detalle: {
                placa: vehiculo?.placa,
                tipo_vehiculo: vehiculo?.tipo_vehiculo,
                torre: vehiculo?.torre,
                numero: vehiculo?.numero,
            },
        })
    } catch (_) { }

    revalidatePath('/vehiculos')
}

export async function getVehiculos(filtros?: {
    torre?: string; numero?: string; tipo?: string; placa?: string; relacion?: string
}) {
    const { supabase } = await getUser()

    let query = supabase
        .from('vehiculos_residentes')
        .select('*, codigos_qr(id, codigo)')
        .eq('activo', true)
        .order('created_at', { ascending: true })

    if (filtros?.torre) query = query.eq('torre', filtros.torre)
    if (filtros?.numero) query = query.eq('numero', filtros.numero)
    if (filtros?.tipo && filtros.tipo !== 'todos') query = query.eq('tipo_vehiculo', filtros.tipo)
    if (filtros?.relacion && filtros.relacion !== 'todos') query = query.eq('relacion', filtros.relacion)
    if (filtros?.placa?.trim()) query = query.ilike('placa', `%${filtros.placa.trim()}%`)

    const { data, error } = await query
    if (error) throw new Error(error.message)
    return data || []
}

// ── Titulares de apartamentos (para mostrar/buscar por nombre) ──
export async function getApartamentosTitulares() {
    const { supabase } = await getUser()
    const { data, error } = await supabase
        .from('apartamentos')
        .select('torre, numero, titular_nombre, titular_telefono, titular_tipo')
    if (error) throw new Error(error.message)
    return data || []
}


// ── Historial de entradas/salidas de UN vehículo ────────────────
// Busca en accesos_qr por el QR del vehículo (cubre cambios de placa) y,
// como respaldo, por placa + torre + apto (cubre accesos manuales sin QR).
export async function getHistorialVehiculo(vehiculoId: string) {
    const { supabase } = await getUser()

    const { data: veh, error: vehErr } = await supabase
        .from('vehiculos_residentes')
        .select('id, torre, numero, placa, codigos_qr(id)')
        .eq('id', vehiculoId)
        .single()
    if (vehErr || !veh) throw new Error('No se encontró el vehículo.')

    const qrIds = ((veh as any).codigos_qr || []).map((q: any) => q.id).filter(Boolean)
    const limpio = (s: string) => String(s).replace(/["\\,()]/g, '')
    const condiciones: string[] = []
    if (qrIds.length) condiciones.push(`codigo_qr_id.in.(${qrIds.join(',')})`)
    condiciones.push(
        `and(placa.eq."${limpio(veh.placa)}",apartamento_torre.eq."${limpio(veh.torre)}",apartamento_numero.eq."${limpio(veh.numero)}")`
    )

    const { data, error } = await supabase
        .from('accesos_qr')
        .select('id, tipo_acceso, metodo, fecha_acceso, vigilante_id')
        .or(condiciones.join(','))
        .order('fecha_acceso', { ascending: false })
        .limit(1000)
    if (error) throw new Error(error.message)

    const filas = data || []
    const vigIds = [...new Set(filas.map((r: any) => r.vigilante_id).filter(Boolean))]
    let vigMap: Record<string, string> = {}
    if (vigIds.length) {
        const { data: vigs } = await supabase.from('vigilantes').select('id, nombre').in('id', vigIds)
        if (vigs) vigMap = Object.fromEntries(vigs.map((v: any) => [v.id, v.nombre]))
    }

    return filas.map((r: any) => ({
        id: r.id as string,
        tipo_acceso: r.tipo_acceso as 'entrada' | 'salida',
        metodo: (r.metodo || 'camara') as 'camara' | 'manual',
        fecha_acceso: r.fecha_acceso as string,
        vigilante_nombre: r.vigilante_id ? (vigMap[r.vigilante_id] || '—') : '—',
    }))
}