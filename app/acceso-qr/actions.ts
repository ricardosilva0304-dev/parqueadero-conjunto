'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { randomBytes } from 'crypto'

// ─────────────────────────────────────────────
// Helper: audit log sin romper si falla
// ─────────────────────────────────────────────

async function auditLog(supabase: any, payload: object) {
    try {
        await supabase.from('audit_log').insert(payload)
    } catch (_) { /* silencioso — el audit no debe romper el flujo principal */ }
}

// ─────────────────────────────────────────────
// Helpers de autenticación
// ─────────────────────────────────────────────

async function getUser() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')
    return { supabase, user }
}

async function verificarAdmin() {
    const { supabase, user } = await getUser()
    const { data: perfil } = await supabase
        .from('perfiles').select('rol').eq('id', user.id).single()
    if (perfil?.rol !== 'admin') throw new Error('Solo el administrador puede realizar esta acción.')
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

// ─────────────────────────────────────────────
// ADMIN — Generar código QR para propietario
// ─────────────────────────────────────────────

export async function generarQRPropietario(payload: {
    torre: string
    numero: string
    fecha_vencimiento?: string
    notas?: string
}) {
    const { supabase, user } = await verificarAdmin()

    // Verificar que el apartamento existe
    const { data: apto } = await supabase
        .from('apartamentos')
        .select('id, titular_nombre')
        .eq('torre', payload.torre)
        .eq('numero', payload.numero)
        .single()

    if (!apto) throw new Error(`No se encontró el apartamento T${payload.torre}-${payload.numero}.`)

    // Verificar que no tenga ya un QR activo
    const { data: existente } = await supabase
        .from('codigos_qr')
        .select('id')
        .eq('apartamento_torre', payload.torre)
        .eq('apartamento_numero', payload.numero)
        .eq('tipo', 'propietario')
        .eq('activo', true)
        .maybeSingle()

    if (existente) {
        throw new Error(`El apartamento T${payload.torre}-${payload.numero} ya tiene un QR activo. Desactívelo primero.`)
    }

    const codigo = randomBytes(24).toString('hex')

    const { data, error } = await supabase.from('codigos_qr').insert({
        codigo,
        tipo: 'propietario',
        apartamento_torre: payload.torre,
        apartamento_numero: payload.numero,
        generado_por: user.id,
        fecha_vencimiento: payload.fecha_vencimiento || null,
        notas: payload.notas || null,
    }).select().single()

    if (error) throw new Error(error.message)

    await auditLog(supabase, {
        usuario_id: user.id,
        accion: 'generar_qr_propietario',
        tabla: 'codigos_qr',
        registro_id: data.id,
        detalle: { torre: payload.torre, numero: payload.numero, titular: apto.titular_nombre }
    })

    revalidatePath('/acceso-qr')
    return data
}

// ─────────────────────────────────────────────
// ADMIN — Generar código QR para visitante
// ─────────────────────────────────────────────

export async function generarQRVisitante(payload: {
    visitante_nombre: string
    visitante_celular?: string
    visita_a?: string
    fecha_vencimiento?: string
    notas?: string
}) {
    const { supabase, user } = await verificarAdmin()

    if (!payload.visitante_nombre?.trim()) throw new Error('El nombre del visitante es obligatorio.')

    const codigo = randomBytes(24).toString('hex')

    const { data, error } = await supabase.from('codigos_qr').insert({
        codigo,
        tipo: 'visitante',
        visitante_nombre: payload.visitante_nombre.trim(),
        visitante_celular: payload.visitante_celular?.trim() || null,
        visita_a: payload.visita_a?.trim() || null,
        generado_por: user.id,
        fecha_vencimiento: payload.fecha_vencimiento || null,
        notas: payload.notas || null,
    }).select().single()

    if (error) throw new Error(error.message)

    await auditLog(supabase, {
        usuario_id: user.id,
        accion: 'generar_qr_visitante',
        tabla: 'codigos_qr',
        registro_id: data.id,
        detalle: { nombre: payload.visitante_nombre, visita_a: payload.visita_a }
    })

    revalidatePath('/acceso-qr')
    return data
}

// ─────────────────────────────────────────────
// ADMIN — Desactivar / Activar un QR
// ─────────────────────────────────────────────

export async function toggleQR(id: string, activo: boolean) {
    const { supabase, user } = await verificarAdmin()

    const { error } = await supabase
        .from('codigos_qr')
        .update({ activo, updated_at: new Date().toISOString() })
        .eq('id', id)

    if (error) throw new Error(error.message)

    await auditLog(supabase, {
        usuario_id: user.id,
        accion: activo ? 'activar_qr' : 'desactivar_qr',
        tabla: 'codigos_qr',
        registro_id: id,
    })

    revalidatePath('/acceso-qr')
}

// ─────────────────────────────────────────────
// ADMIN — Eliminar un QR
// ─────────────────────────────────────────────

export async function eliminarQR(id: string) {
    const { supabase, user } = await verificarAdmin()

    const { error } = await supabase.from('codigos_qr').delete().eq('id', id)
    if (error) throw new Error(error.message)

    await auditLog(supabase, {
        usuario_id: user.id,
        accion: 'eliminar_qr',
        tabla: 'codigos_qr',
        registro_id: id,
    })

    revalidatePath('/acceso-qr')
}

// ─────────────────────────────────────────────
// ADMIN — Listar todos los QRs
// ─────────────────────────────────────────────

export async function getCodigosQR() {
    const { supabase } = await getUser()

    const { data, error } = await supabase
        .from('codigos_qr')
        .select('*')
        .order('created_at', { ascending: false })

    if (error) throw new Error(error.message)
    return data || []
}

// ─────────────────────────────────────────────
// VIGILANTE — Validar y escanear un QR
// ─────────────────────────────────────────────

export type ResultadoScanQR =
    | { ok: true; tipo: 'propietario'; qr: any; apartamento: any; vehiculos: any[]; ultimoAcceso: any | null }
    | { ok: true; tipo: 'visitante'; qr: any; ultimoAcceso: any | null }
    | { ok: false; error: string; codigo_error: 'INVALIDO' | 'INACTIVO' | 'VENCIDO' | 'ERROR' }

export async function validarQR(codigo: string): Promise<ResultadoScanQR> {
    try {
        const { supabase } = await verificarVigilante()

        // 1. Buscar el QR
        const { data: qr, error } = await supabase
            .from('codigos_qr')
            .select('*')
            .eq('codigo', codigo.trim())
            .maybeSingle()

        if (error) return { ok: false, error: 'Error al consultar la base de datos.', codigo_error: 'ERROR' }
        if (!qr) return { ok: false, error: 'Código QR no reconocido. No existe en el sistema.', codigo_error: 'INVALIDO' }

        // 2. Verificar si está activo
        if (!qr.activo) {
            return { ok: false, error: 'Este código QR ha sido desactivado por el administrador.', codigo_error: 'INACTIVO' }
        }

        // 3. Verificar vencimiento
        if (qr.fecha_vencimiento && new Date(qr.fecha_vencimiento) < new Date()) {
            return { ok: false, error: 'Este código QR está vencido. Contacte al administrador.', codigo_error: 'VENCIDO' }
        }

        // 4. Obtener último acceso
        const { data: ultimoAcceso } = await supabase
            .from('accesos_qr')
            .select('tipo_acceso, fecha_acceso')
            .eq('codigo_qr_id', qr.id)
            .order('fecha_acceso', { ascending: false })
            .limit(1)
            .maybeSingle()

        // 5. Si es propietario, traer apartamento y vehículos
        if (qr.tipo === 'propietario') {
            const { data: apartamento } = await supabase
                .from('apartamentos')
                .select('torre, numero, titular_nombre, titular_telefono, miembros')
                .eq('torre', qr.apartamento_torre)
                .eq('numero', qr.apartamento_numero)
                .maybeSingle()

            const { data: vehiculos } = await supabase
                .from('vehiculos_residentes')
                .select('placa, tipo_vehiculo, descripcion, relacion')
                .eq('torre', qr.apartamento_torre)
                .eq('numero', qr.apartamento_numero)
                .eq('activo', true)

            return {
                ok: true,
                tipo: 'propietario',
                qr,
                apartamento: apartamento || null,
                vehiculos: vehiculos || [],
                ultimoAcceso: ultimoAcceso || null,
            }
        }

        // 6. Si es visitante
        return {
            ok: true,
            tipo: 'visitante',
            qr,
            ultimoAcceso: ultimoAcceso || null,
        }
    } catch (err: any) {
        return { ok: false, error: err.message || 'Error inesperado al validar el QR.', codigo_error: 'ERROR' }
    }
}

// ─────────────────────────────────────────────
// VIGILANTE — Registrar acceso (entrada/salida)
// ─────────────────────────────────────────────

export async function registrarAccesoQR(payload: {
    codigo_qr_id: string
    tipo_acceso: 'entrada' | 'salida'
    placa?: string
    tipo_vehiculo?: string
    info_snapshot?: any
}) {
    const { supabase, user } = await verificarVigilante()

    let registro_id: string | undefined

    // Si es visitante con entrada, crear registro en tabla 'registros' existente
    if (payload.info_snapshot?.tipo === 'visitante' && payload.tipo_acceso === 'entrada') {
        const snap = payload.info_snapshot
        const { data: reg, error: regErr } = await supabase.from('registros').insert({
            placa: snap.placa || 'QR-VISIT',
            tipo_vehiculo: snap.tipo_vehiculo || 'carro',
            visita_a: snap.visita_a || null,
            celular: snap.celular || null,
            estado_registro: 'activo',
            fecha_entrada: new Date().toISOString(),
            registrado_por: user.id,
            origen: 'qr',
            notas_internas: `Acceso por QR · Visitante: ${snap.visitante_nombre || ''}`,
        }).select('id').single()

        if (!regErr && reg) registro_id = reg.id
    }

    // Si es visitante con salida, cerrar el registro activo vinculado al QR
    if (payload.info_snapshot?.tipo === 'visitante' && payload.tipo_acceso === 'salida') {
        // Buscar el último acceso de entrada con su registro_id
        const { data: ultimaEntrada } = await supabase
            .from('accesos_qr')
            .select('registro_id')
            .eq('codigo_qr_id', payload.codigo_qr_id)
            .eq('tipo_acceso', 'entrada')
            .order('fecha_acceso', { ascending: false })
            .limit(1)
            .maybeSingle()

        if (ultimaEntrada?.registro_id) {
            await supabase.from('registros').update({
                estado_registro: 'finalizado',
                fecha_salida: new Date().toISOString(),
                valor_cobrado: 0,
                estado_pago: 'pendiente',
                motivo_pendiente: 'Acceso por QR — sin cobro directo',
            }).eq('id', ultimaEntrada.registro_id)
        }
    }

    // Insertar en accesos_qr
    const { data, error } = await supabase.from('accesos_qr').insert({
        codigo_qr_id: payload.codigo_qr_id,
        tipo_acceso: payload.tipo_acceso,
        escaneado_por: user.id,
        placa: payload.placa || null,
        tipo_vehiculo: payload.tipo_vehiculo || null,
        registro_id: registro_id || null,
        info_snapshot: payload.info_snapshot || null,
        fecha_acceso: new Date().toISOString(),
    }).select().single()

    if (error) throw new Error(error.message)

    // Audit log
    await auditLog(supabase, {
        usuario_id: user.id,
        accion: `acceso_qr_${payload.tipo_acceso}`,
        tabla: 'accesos_qr',
        registro_id: data.id,
        detalle: { tipo_acceso: payload.tipo_acceso, ...payload.info_snapshot }
    })

    revalidatePath('/acceso-qr')
    revalidatePath('/visitantes')
    revalidatePath('/historial')
    return data
}

// ─────────────────────────────────────────────
// Historial de accesos QR
// ─────────────────────────────────────────────

export async function getAccesosQR(limite = 100) {
    const { supabase } = await getUser()

    const { data, error } = await supabase
        .from('accesos_qr')
        .select('*, codigos_qr(tipo, visitante_nombre, apartamento_torre, apartamento_numero)')
        .order('fecha_acceso', { ascending: false })
        .limit(limite)

    if (error) throw new Error(error.message)
    return data || []
}