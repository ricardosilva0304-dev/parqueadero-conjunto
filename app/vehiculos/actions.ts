'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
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
    if (!user) redirect('/login')
    return { supabase, user }
}

async function verificarVigilante() {
    const { supabase, user } = await getUser()
    const { data: perfil } = await supabase
        .from('perfiles').select('rol, nombre').eq('id', user.id).single()
    if (!perfil || !['admin', 'vigilante'].includes(perfil.rol)) {
        throw new Error('Solo vigilantes o administradores pueden escanear códigos QR.')
    }
    return { supabase, user, perfil }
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

        // ✅ FIX: audit log en edición de vehículo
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

        // ✅ FIX: audit log en creación de vehículo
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

    const { error } = await supabase
        .from('vehiculos_residentes')
        .delete()
        .eq('id', id)
    if (error) throw new Error(error.message)

    // ✅ FIX: audit log en eliminación de vehículo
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
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('No autenticado')

    let query = supabase
        .from('vehiculos_residentes')
        .select('*')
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

// ── Titulares de apartamentos (para mostrar/buscar por nombre y para el QR) ──
export async function getApartamentosTitulares() {
    const { supabase } = await getUser()
    const { data, error } = await supabase
        .from('apartamentos')
        .select('torre, numero, titular_nombre, titular_telefono, titular_tipo')
    if (error) throw new Error(error.message)
    return data || []
}

// ════════════════════════════════════════════════════════════════
// CÓDIGOS QR — viven aquí (Vehículos), no en Propietarios.
// La generación de QR de VISITANTE fue retirada a propósito: ya no
// se pueden crear nuevos. Los que ya existían en la base de datos NO
// se eliminan (siguen siendo válidos y consultables/desactivables).
// ════════════════════════════════════════════════════════════════

// ── Vigilantes activos (para el selector del escáner) ──────────
export async function getVigilantesQR() {
    const { supabase } = await getUser()
    const { data, error } = await supabase
        .from('vigilantes')
        .select('id, nombre')
        .eq('activo', true)
        .order('nombre')
    if (error) throw new Error(error.message)
    return data || []
}

// ── Generar QR propietario ──────────────────────────────────────
// Se llama directamente desde la tarjeta del vehículo: ya se conoce
// torre/número/relación, no hace falta volver a buscar el apartamento.
export async function generarQRPropietario(payload: {
    torre: string
    numero: string
    nombre_arrendatario?: string
    fecha_vencimiento?: string
    notas?: string
}) {
    const { supabase, user } = await verificarAdmin()
    const { data: apto } = await supabase
        .from('apartamentos')
        .select('id, titular_nombre')
        .eq('torre', payload.torre)
        .eq('numero', payload.numero)
        .single()
    if (!apto) throw new Error(`No se encontró el apartamento T${payload.torre}-${payload.numero}.`)
    const { data: existente } = await supabase
        .from('codigos_qr')
        .select('id')
        .eq('apartamento_torre', payload.torre)
        .eq('apartamento_numero', payload.numero)
        .eq('tipo', 'propietario')
        .eq('activo', true)
        .maybeSingle()
    if (existente) throw new Error(`El apartamento T${payload.torre}-${payload.numero} ya tiene un QR activo. Desactívalo primero.`)
    const codigo = randomBytes(24).toString('hex')
    const { data, error } = await supabase.from('codigos_qr').insert({
        codigo, tipo: 'propietario',
        apartamento_torre: payload.torre, apartamento_numero: payload.numero,
        generado_por: user.id,
        fecha_vencimiento: payload.fecha_vencimiento || null,
        notas: payload.notas || null,
        visitante_nombre: payload.nombre_arrendatario?.trim() || null,
    }).select().single()
    if (error) throw new Error(error.message)
    await auditLog(supabase, { usuario_id: user.id, accion: 'generar_qr_propietario', tabla: 'codigos_qr', registro_id: data.id, detalle: { torre: payload.torre, numero: payload.numero, titular: apto.titular_nombre, arrendatario: payload.nombre_arrendatario || null } })
    revalidatePath('/vehiculos')
    return data
}

// ── Toggle QR (activar/desactivar) ──────────────────────────────
export async function toggleQR(id: string, activo: boolean) {
    const { supabase, user } = await verificarAdmin()
    const { error } = await supabase.from('codigos_qr').update({ activo, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) throw new Error(error.message)
    await auditLog(supabase, { usuario_id: user.id, accion: activo ? 'activar_qr' : 'desactivar_qr', tabla: 'codigos_qr', registro_id: id })
    revalidatePath('/vehiculos')
}

// ── Eliminar QR ───────────────────────────────────────────────
// Solo se usa para QR de propietario (mal generados, apto liberado, etc).
// Los QR de visitante existentes no se pueden eliminar desde la UI.
export async function eliminarQR(id: string) {
    const { supabase, user } = await verificarAdmin()
    const { data: qr } = await supabase.from('codigos_qr').select('tipo').eq('id', id).maybeSingle()
    if (qr?.tipo === 'visitante') throw new Error('Los QR de visitante ya no se pueden eliminar desde aquí.')
    const { error } = await supabase.from('codigos_qr').delete().eq('id', id)
    if (error) throw new Error(error.message)
    await auditLog(supabase, { usuario_id: user.id, accion: 'eliminar_qr', tabla: 'codigos_qr', registro_id: id })
    revalidatePath('/vehiculos')
}

// ── Listar QRs (propietario + visitantes ya existentes) ─────────
export async function getCodigosQR() {
    const { supabase } = await getUser()
    const { data, error } = await supabase.from('codigos_qr').select('*').order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return data || []
}

// ── Validar QR (usado por el escáner) ────────────────────────────
export type ResultadoScanQR =
    | { ok: true; tipo: 'propietario'; qr: any; apartamento: any; vehiculos: any[]; ultimoAcceso: any | null }
    | { ok: true; tipo: 'visitante'; qr: any; ultimoAcceso: any | null }
    | { ok: false; error: string; codigo_error: 'INVALIDO' | 'INACTIVO' | 'VENCIDO' | 'ERROR' }

export async function validarQR(codigo: string): Promise<ResultadoScanQR> {
    try {
        const { supabase } = await verificarVigilante()
        const { data: qr, error } = await supabase.from('codigos_qr').select('*').eq('codigo', codigo.trim()).maybeSingle()
        if (error) return { ok: false, error: 'Error al consultar la base de datos.', codigo_error: 'ERROR' }
        if (!qr) return { ok: false, error: 'Código QR no reconocido. No existe en el sistema.', codigo_error: 'INVALIDO' }
        if (!qr.activo) return { ok: false, error: 'Este código QR ha sido desactivado por el administrador.', codigo_error: 'INACTIVO' }
        if (qr.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()) return { ok: false, error: 'Este código QR está vencido. Contacte al administrador.', codigo_error: 'VENCIDO' }
        const { data: ultimoAcceso } = await supabase.from('accesos_qr').select('tipo_acceso, fecha_acceso').eq('codigo_qr_id', qr.id).order('fecha_acceso', { ascending: false }).limit(1).maybeSingle()
        if (qr.tipo === 'propietario') {
            const { data: apartamento } = await supabase.from('apartamentos').select('torre, numero, titular_nombre, titular_telefono, miembros').eq('torre', qr.apartamento_torre).eq('numero', qr.apartamento_numero).maybeSingle()
            const { data: vehiculos } = await supabase.from('vehiculos_residentes').select('placa, tipo_vehiculo, descripcion, relacion').eq('torre', qr.apartamento_torre).eq('numero', qr.apartamento_numero).eq('activo', true)
            return { ok: true, tipo: 'propietario', qr, apartamento: apartamento || null, vehiculos: vehiculos || [], ultimoAcceso: ultimoAcceso || null }
        }
        return { ok: true, tipo: 'visitante', qr, ultimoAcceso: ultimoAcceso || null }
    } catch (err: any) {
        return { ok: false, error: err.message || 'Error inesperado al validar el QR.', codigo_error: 'ERROR' }
    }
}

// ── Helper: número de recibo atómico ──────────────────────────
// IMPORTANTE: no usar un fallback de "SELECT max(numero_recibo)+1" aquí.
// Ese cálculo no es atómico: si dos vigilantes registran un ingreso al mismo
// tiempo, ambos podrían leer el mismo último número y generar un recibo
// duplicado. La función get_next_numero_recibo() en la base de datos usa
// un advisory lock para garantizar unicidad; si esa RPC falla, es mejor
// detener el registro con un error claro que arriesgarse a un duplicado.
async function getNextNumeroRecibo(supabase: any): Promise<number> {
    const { data, error } = await supabase.rpc('get_next_numero_recibo')
    if (error || typeof data !== 'number') {
        throw new Error('No se pudo generar el número de recibo. Intenta de nuevo en unos segundos.')
    }
    return data
}

// ── Registrar acceso QR con vigilante ────────────────────────
export async function registrarAccesoQR(payload: {
    codigo_qr_id: string
    tipo_acceso: 'entrada' | 'salida'
    placa?: string
    tipo_vehiculo?: string
    info_snapshot?: any
    vigilante_id?: string
    estado_pago?: 'pagado' | 'pendiente'
    valor_cobrado?: number
    motivo_pendiente?: string
}) {
    const { supabase, user } = await verificarVigilante()
    let registro_id: string | undefined

    if (payload.info_snapshot?.tipo === 'visitante' && payload.tipo_acceso === 'entrada') {
        const snap = payload.info_snapshot
        const numero_recibo = await getNextNumeroRecibo(supabase)

        const { data: reg, error: regErr } = await supabase.from('registros').insert({
            placa: snap.placa?.trim() || null,
            tipo_vehiculo: snap.tipo_vehiculo || 'carro',
            visita_a: snap.visita_a || null,
            celular: snap.celular || null,
            numero_recibo,
            estado_registro: 'activo',
            fecha_entrada: new Date().toISOString(),
            registrado_por: user.id,
            vigilante_entrada_id: payload.vigilante_id || null,
            origen: 'qr',
            notas_internas: `Acceso por QR · Visitante: ${snap.visitante_nombre || ''}`,
        }).select('id').single()
        if (!regErr && reg) registro_id = reg.id
    }

    if (payload.info_snapshot?.tipo === 'visitante' && payload.tipo_acceso === 'salida') {
        const { data: ultimaEntrada } = await supabase
            .from('accesos_qr')
            .select('registro_id')
            .eq('codigo_qr_id', payload.codigo_qr_id)
            .eq('tipo_acceso', 'entrada')
            .order('fecha_acceso', { ascending: false })
            .limit(1)
            .maybeSingle()

        const registroIdACerrar = ultimaEntrada?.registro_id

        if (registroIdACerrar) {
            const { error: updateErr } = await supabase.from('registros').update({
                estado_registro: 'finalizado',
                fecha_salida: new Date().toISOString(),
                valor_cobrado: payload.valor_cobrado ?? 0,
                estado_pago: payload.estado_pago ?? 'pendiente',
                vigilante_salida_id: payload.vigilante_id || null,
                motivo_pendiente: payload.motivo_pendiente || null,
            }).eq('id', registroIdACerrar)

            if (updateErr) throw new Error(`No se pudo cerrar el registro de entrada: ${updateErr.message}`)
        }
    }

    const { data, error } = await supabase.from('accesos_qr').insert({
        codigo_qr_id: payload.codigo_qr_id,
        tipo_acceso: payload.tipo_acceso,
        escaneado_por: user.id,
        vigilante_id: payload.vigilante_id || null,
        placa: payload.placa || null,
        tipo_vehiculo: payload.tipo_vehiculo || null,
        registro_id: registro_id || null,
        info_snapshot: payload.info_snapshot || null,
        fecha_acceso: new Date().toISOString(),
    }).select().single()

    if (error) throw new Error(error.message)

    await auditLog(supabase, { usuario_id: user.id, accion: `acceso_qr_${payload.tipo_acceso}`, tabla: 'accesos_qr', registro_id: data.id, detalle: { tipo_acceso: payload.tipo_acceso, vigilante_id: payload.vigilante_id, ...payload.info_snapshot } })

    revalidatePath('/vehiculos')
    revalidatePath('/visitantes')
    revalidatePath('/historial')
    return data
}