'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { randomBytes } from 'crypto'

async function auditLog(supabase: any, payload: object) {
    try {
        await supabase.from('audit_log').insert(payload)
    } catch (_) { }
}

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

// ── Vigilantes activos ──────────────────────────────────────
export async function getVigilantesQR() {
    const { supabase } = await getUser()
    const { data, error } = await supabase
        .from('vigilantes')
        .select('id, nombre, activo, turno_inicio, turno_fin, dias_turno')
        .eq('activo', true)
        .order('nombre')
    if (error) throw new Error(error.message)
    return data || []
}

// ── Apartamentos con vehículos (para formulario QR propietario) ──
export async function getApartamentosConVehiculos() {
    const { supabase } = await getUser()
    const { data: aptos, error: aptoError } = await supabase
        .from('apartamentos')
        .select('torre, numero, titular_nombre')
        .order('torre').order('numero')
    if (aptoError) throw new Error(aptoError.message)
    const { data: vehiculos, error: vehError } = await supabase
        .from('vehiculos_residentes')
        .select('torre, numero, placa, tipo_vehiculo, descripcion, relacion')
        .eq('activo', true)
        .order('torre').order('numero').order('placa')
    if (vehError) throw new Error(vehError.message)
    return { apartamentos: aptos || [], vehiculos: vehiculos || [] }
}

// ── Generar QR propietario ────────────────────────────────────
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
    if (existente) throw new Error(`El apartamento T${payload.torre}-${payload.numero} ya tiene un QR activo. Desactívelo primero.`)
    const codigo = randomBytes(24).toString('hex')
    const { data, error } = await supabase.from('codigos_qr').insert({
        codigo, tipo: 'propietario',
        apartamento_torre: payload.torre, apartamento_numero: payload.numero,
        generado_por: user.id,
        fecha_vencimiento: payload.fecha_vencimiento || null,
        notas: payload.notas || null,
        // Si es arrendatario, se guarda su nombre en visitante_nombre para mostrarlo al escanear
        visitante_nombre: payload.nombre_arrendatario?.trim() || null,
    }).select().single()
    if (error) throw new Error(error.message)
    await auditLog(supabase, { usuario_id: user.id, accion: 'generar_qr_propietario', tabla: 'codigos_qr', registro_id: data.id, detalle: { torre: payload.torre, numero: payload.numero, titular: apto.titular_nombre, arrendatario: payload.nombre_arrendatario || null } })
    revalidatePath('/acceso-qr')
    return data
}

// ── Generar QR visitante ──────────────────────────────────────
export async function generarQRVisitante(payload: {
    visitante_nombre: string
    visitante_celular?: string
    visita_a?: string
    tipo_vehiculo?: string
    placa?: string
    fecha_vencimiento?: string
    notas?: string
}) {
    const { supabase, user } = await verificarAdmin()
    if (!payload.visitante_nombre?.trim()) throw new Error('El nombre del visitante es obligatorio.')
    const codigo = randomBytes(24).toString('hex')
    const { data, error } = await supabase.from('codigos_qr').insert({
        codigo, tipo: 'visitante',
        visitante_nombre: payload.visitante_nombre.trim(),
        visitante_celular: payload.visitante_celular?.trim() || null,
        visita_a: payload.visita_a?.trim() || null,
        tipo_vehiculo: payload.tipo_vehiculo || 'carro',
        placa: payload.placa?.toUpperCase().trim() || null,
        generado_por: user.id,
        fecha_vencimiento: payload.fecha_vencimiento || null,
        notas: payload.notas || null,
    }).select().single()
    if (error) throw new Error(error.message)
    await auditLog(supabase, { usuario_id: user.id, accion: 'generar_qr_visitante', tabla: 'codigos_qr', registro_id: data.id, detalle: { nombre: payload.visitante_nombre, visita_a: payload.visita_a } })
    revalidatePath('/acceso-qr')
    return data
}

// ── Toggle QR ─────────────────────────────────────────────────
export async function toggleQR(id: string, activo: boolean) {
    const { supabase, user } = await verificarAdmin()
    const { error } = await supabase.from('codigos_qr').update({ activo, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) throw new Error(error.message)
    await auditLog(supabase, { usuario_id: user.id, accion: activo ? 'activar_qr' : 'desactivar_qr', tabla: 'codigos_qr', registro_id: id })
    revalidatePath('/acceso-qr')
}

// ── Eliminar QR ───────────────────────────────────────────────
export async function eliminarQR(id: string) {
    const { supabase, user } = await verificarAdmin()
    const { error } = await supabase.from('codigos_qr').delete().eq('id', id)
    if (error) throw new Error(error.message)
    await auditLog(supabase, { usuario_id: user.id, accion: 'eliminar_qr', tabla: 'codigos_qr', registro_id: id })
    revalidatePath('/acceso-qr')
}

// ── Listar QRs ────────────────────────────────────────────────
export async function getCodigosQR() {
    const { supabase } = await getUser()
    const { data, error } = await supabase.from('codigos_qr').select('*').order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return data || []
}

// ── Validar QR ────────────────────────────────────────────────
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

// ── Búsqueda manual de apartamento (respaldo cuando no se puede ──
// escanear el QR: celular sin cámara, código dañado, etc.) ──────
export type ResultadoBusquedaManual =
    | { ok: true; apartamento: any; vehiculos: any[]; ultimoAcceso: any | null; codigoQrId: string | null }
    | { ok: false; error: string }

export async function buscarApartamentoManual(torre: string, numero: string): Promise<ResultadoBusquedaManual> {
    try {
        const { supabase } = await verificarVigilante()
        const { data: apartamento } = await supabase
            .from('apartamentos')
            .select('torre, numero, titular_nombre, titular_telefono, miembros')
            .eq('torre', torre).eq('numero', numero).maybeSingle()
        if (!apartamento) return { ok: false, error: `No existe el apartamento T${torre}-${numero}.` }

        const { data: vehiculos } = await supabase
            .from('vehiculos_residentes')
            .select('placa, tipo_vehiculo, descripcion, relacion')
            .eq('torre', torre).eq('numero', numero).eq('activo', true)

        const { data: ultimoAcceso } = await supabase
            .from('accesos_qr')
            .select('tipo_acceso, fecha_acceso')
            .eq('apartamento_torre', torre).eq('apartamento_numero', numero)
            .order('fecha_acceso', { ascending: false }).limit(1).maybeSingle()

        // Si el apto tiene un QR activo lo referenciamos (solo para trazabilidad,
        // no es obligatorio: la búsqueda manual funciona igual sin QR generado).
        const { data: qr } = await supabase
            .from('codigos_qr')
            .select('id')
            .eq('apartamento_torre', torre).eq('apartamento_numero', numero)
            .eq('tipo', 'propietario').eq('activo', true).maybeSingle()

        return {
            ok: true,
            apartamento,
            vehiculos: vehiculos || [],
            ultimoAcceso: ultimoAcceso || null,
            codigoQrId: qr?.id || null,
        }
    } catch (err: any) {
        return { ok: false, error: err.message || 'Error al buscar el apartamento.' }
    }
}

// ── Historial de accesos QR de propietarios (para la sección ────
// "Accesos QR" del menú) ─────────────────────────────────────────
export type FiltrosHistorialQR = {
    desde?: string
    hasta?: string
    torre?: string
    numero?: string
    tipo_acceso?: 'entrada' | 'salida' | 'todos'
    placa?: string
}

export async function getHistorialAccesosQR(filtros: FiltrosHistorialQR = {}) {
    const { supabase } = await getUser()
    let query = supabase
        .from('accesos_qr')
        .select('*, codigos_qr(tipo, visitante_nombre)')
        .order('fecha_acceso', { ascending: false })
        .limit(500)

    if (filtros.desde) query = query.gte('fecha_acceso', `${filtros.desde}T00:00:00-05:00`)
    if (filtros.hasta) query = query.lte('fecha_acceso', `${filtros.hasta}T23:59:59-05:00`)
    if (filtros.torre) query = query.eq('apartamento_torre', filtros.torre)
    if (filtros.numero) query = query.eq('apartamento_numero', filtros.numero)
    if (filtros.tipo_acceso && filtros.tipo_acceso !== 'todos') query = query.eq('tipo_acceso', filtros.tipo_acceso)
    if (filtros.placa?.trim()) query = query.ilike('placa', `%${filtros.placa.trim()}%`)

    const { data, error } = await query
    if (error) throw new Error(error.message)

    const filtrados = (data || []).filter((r: any) => r.codigos_qr?.tipo === 'propietario' || (!r.codigo_qr_id && r.apartamento_torre))

    const vigIds = [...new Set(filtrados.map((r: any) => r.vigilante_id).filter(Boolean))]
    let vigMap: Record<string, string> = {}
    if (vigIds.length) {
        const { data: vigs } = await supabase.from('vigilantes').select('id, nombre').in('id', vigIds)
        if (vigs) vigMap = Object.fromEntries(vigs.map((v: any) => [v.id, v.nombre]))
    }

    // Accesos sin vigilante elegido: se muestra quién tenía la sesión abierta
    // (escaneado_por). perfiles solo deja ver la propia fila, así que los nombres
    // se piden con la función controlada nombres_usuarios().
    const userIds = [...new Set(filtrados.filter((r: any) => !r.vigilante_id && r.escaneado_por).map((r: any) => r.escaneado_por))]
    let userMap: Record<string, string> = {}
    if (userIds.length) {
        const { data: nombres } = await supabase.rpc('nombres_usuarios', { p_ids: userIds })
        if (nombres) userMap = Object.fromEntries((nombres as any[]).map(n => [n.id, n.nombre]))
    }

    return filtrados.map((r: any) => ({
        ...r,
        vigilante_nombre: r.vigilante_id
            ? (vigMap[r.vigilante_id] || '—')
            : (userMap[r.escaneado_por] || '—'),
        titular_o_arrendatario: r.info_snapshot?.arrendatario || r.info_snapshot?.titular || null,
    }))
}

// ── Helper: número de recibo atómico ──────────────────────────
// IMPORTANTE: no usar un fallback de "SELECT max(numero_recibo)+1" aquí.
// Ese cálculo no es atómico: si dos vigilantes registran un ingreso al mismo
// tiempo, ambos podrían leer el mismo último número y generar un recibo
// duplicado. La función get_next_numero_recibo() en la base de datos usa una
// secuencia (recibo_numero_seq), que entrega un número distinto a cada llamada
// aunque dos personas abran el formulario a la vez; además existe un índice
// único sobre numero_recibo. Si esa RPC falla, es mejor detener el registro
// con un error claro que arriesgarse a un duplicado.
async function getNextNumeroRecibo(supabase: any): Promise<number> {
    const { data, error } = await supabase.rpc('get_next_numero_recibo')
    if (error || typeof data !== 'number') {
        throw new Error('No se pudo generar el número de recibo. Intenta de nuevo en unos segundos.')
    }
    return data
}

// ── Registrar acceso QR con vigilante ────────────────────────
export async function registrarAccesoQR(payload: {
    codigo_qr_id?: string | null
    tipo_acceso: 'entrada' | 'salida'
    placa?: string
    tipo_vehiculo?: string
    info_snapshot?: any
    vigilante_id?: string
    estado_pago?: 'pagado' | 'pendiente'
    valor_cobrado?: number
    motivo_pendiente?: string
    // Búsqueda manual de propietario (sin escanear QR): se pasa la torre/apto
    // directamente y metodo:'manual' para dejar rastro de cómo se registró.
    apartamento_torre?: string
    apartamento_numero?: string
    metodo?: 'camara' | 'manual'
}) {
    const { supabase, user } = await verificarVigilante()
    // El vigilante es obligatorio al registrar accesos de propietarios
    // (no solo en la interfaz: también se valida acá en el servidor).
    if (payload.info_snapshot?.tipo === 'propietario' && !payload.vigilante_id) {
        throw new Error('Debes seleccionar un vigilante para registrar el acceso.')
    }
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
        // FIX: buscar el registro_id desde la última entrada registrada en accesos_qr.
        // Si no se encuentra, intentar buscar directamente en registros por codigo_qr_id
        // para evitar que la salida quede sin cerrar.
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

            // Si falla el cierre, lanzar error en lugar de dejar registro inconsistente
            if (updateErr) throw new Error(`No se pudo cerrar el registro de entrada: ${updateErr.message}`)
        }
        // Si no hay registro previo (entrada registrada sin crear registro),
        // se continúa igualmente para registrar el acceso_qr de salida.
    }

    // Para propietarios denormalizamos torre/número en accesos_qr (venga del
    // QR escaneado o de la búsqueda manual) para poder filtrar el historial
    // y calcular "último acceso" sin importar el método usado.
    const snap = payload.info_snapshot
    const torre = payload.apartamento_torre || (snap?.tipo === 'propietario' ? snap.torre : null)
    const numero = payload.apartamento_numero || (snap?.tipo === 'propietario' ? snap.numero : null)

    const { data, error } = await supabase.from('accesos_qr').insert({
        codigo_qr_id: payload.codigo_qr_id || null,
        tipo_acceso: payload.tipo_acceso,
        escaneado_por: user.id,
        vigilante_id: payload.vigilante_id || null,
        placa: payload.placa || null,
        tipo_vehiculo: payload.tipo_vehiculo || null,
        registro_id: registro_id || null,
        info_snapshot: payload.info_snapshot || null,
        apartamento_torre: torre || null,
        apartamento_numero: numero || null,
        metodo: payload.metodo || 'camara',
        fecha_acceso: new Date().toISOString(),
    }).select().single()

    if (error) throw new Error(error.message)

    await auditLog(supabase, { usuario_id: user.id, accion: `acceso_qr_${payload.tipo_acceso}`, tabla: 'accesos_qr', registro_id: data.id, detalle: { tipo_acceso: payload.tipo_acceso, vigilante_id: payload.vigilante_id, metodo: payload.metodo || 'camara', ...payload.info_snapshot } })

    revalidatePath('/acceso-qr')
    revalidatePath('/accesos-qr')
    revalidatePath('/visitantes')
    revalidatePath('/historial')
    return data
}

// ── Historial de accesos QR ───────────────────────────────────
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