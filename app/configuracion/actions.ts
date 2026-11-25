'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { randomBytes } from 'crypto'
import {
    normalizarAlertas, normalizarSeguridad, normalizarImpresion, normalizarCapacidad, PERMISOS,
    type ClavePermiso,
} from '@/lib/config'
import { PRESETS_MARCA } from '@/lib/brand'

async function verificarAdmin() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('No autenticado')

    const { data: perfil } = await supabase
        .from('perfiles').select('rol').eq('id', user.id).single()

    if (perfil?.rol !== 'admin') throw new Error('Acción no permitida: se requiere rol admin')
    return { supabase, user }
}

export async function guardarTarifas(formData: FormData) {
    const { supabase, user } = await verificarAdmin()

    const tarifa_carro = parseInt(formData.get('tarifa_carro') as string)
    const tarifa_moto = parseInt(formData.get('tarifa_moto') as string)

    if (isNaN(tarifa_carro) || isNaN(tarifa_moto) || tarifa_carro < 0 || tarifa_moto < 0) {
        throw new Error('Tarifas inválidas')
    }

    // ✅ upsert en lugar de update para no fallar si la fila id=1 no existe
    const { error } = await supabase
        .from('configuracion')
        .upsert({ id: 1, tarifa_carro, tarifa_moto }, { onConflict: 'id' })

    if (error) throw new Error(error.message)

    await supabase.from('audit_log').insert({
        usuario_id: user.id,
        accion: 'config_tarifas',
        tabla: 'configuracion',
        detalle: { tarifa_carro, tarifa_moto }
    })

    revalidatePath('/configuracion')
}

// ✅ FIX: Nueva función para guardar los datos del condominio que aparecen
// en el recibo imprimible. Antes estaban hardcodeados en recibo-print.tsx.
// Ahora el admin puede editarlos desde la interfaz de configuración.
//
// Requiere agregar estas columnas a la tabla `configuracion` en Supabase SQL Editor:
//
//   alter table configuracion
//     add column if not exists nombre_condominio text,
//     add column if not exists nombre_linea2     text,
//     add column if not exists nit               text,
//     add column if not exists direccion         text,
//     add column if not exists email_contacto    text;
//
export async function guardarInfoCondominio(formData: FormData) {
    const { supabase, user } = await verificarAdmin()

    const nombre_condominio = (formData.get('nombre_condominio') as string)?.trim()
    const nombre_linea2 = (formData.get('nombre_linea2') as string)?.trim() || null
    const nit = (formData.get('nit') as string)?.trim() || null
    const direccion = (formData.get('direccion') as string)?.trim() || null
    const email_contacto = (formData.get('email_contacto') as string)?.trim() || null

    if (!nombre_condominio || nombre_condominio.length < 3) {
        throw new Error('El nombre del condominio es obligatorio.')
    }

    const { error } = await supabase
        .from('configuracion')
        .upsert({
            id: 1,
            nombre_condominio,
            nombre_linea2,
            nit,
            direccion,
            email_contacto,
        }, { onConflict: 'id' })

    if (error) throw new Error(error.message)

    await supabase.from('audit_log').insert({
        usuario_id: user.id,
        accion: 'config_info_condominio',
        tabla: 'configuracion',
        detalle: { nombre_condominio, nit, direccion, email_contacto }
    })

    revalidatePath('/configuracion')
    revalidatePath('/historial')
    revalidatePath('/visitantes')
}

export async function crearVigilante(formData: FormData): Promise<{ error?: string }> {
    try {
        const { supabase, user } = await verificarAdmin()

        const cedula = (formData.get('cedula') as string)?.trim()
        const nombre = (formData.get('nombre') as string)?.trim()

        if (!cedula || cedula.length < 3) return { error: 'La cédula debe tener al menos 3 dígitos' }
        if (!nombre || nombre.length < 3) return { error: 'El nombre debe tener al menos 3 caracteres' }

        const { error } = await supabase.from('vigilantes').insert({ cedula, nombre })

        if (error) {
            if (error.code === '23505') return { error: 'Ya existe un vigilante con esa cédula' }
            return { error: error.message }
        }

        await supabase.from('audit_log').insert({
            usuario_id: user.id,
            accion: 'crear_vigilante',
            tabla: 'vigilantes',
            detalle: { cedula, nombre }
        })

        revalidatePath('/configuracion')
        return {}
    } catch (err: any) {
        return { error: err.message ?? 'Error inesperado al crear vigilante' }
    }
}

export async function editarVigilante(vigilanteId: string, formData: FormData): Promise<{ error?: string }> {
    try {
        const { supabase, user } = await verificarAdmin()

        const nombre = (formData.get('nombre') as string)?.trim()
        const cedula = (formData.get('cedula') as string)?.trim()

        if (!nombre || nombre.length < 3) return { error: 'El nombre debe tener al menos 3 caracteres' }
        if (!cedula || cedula.length < 3) return { error: 'La cédula debe tener al menos 3 dígitos' }

        const { error } = await supabase
            .from('vigilantes')
            .update({ nombre, cedula })
            .eq('id', vigilanteId)

        if (error) {
            if (error.code === '23505') return { error: 'Ya existe un vigilante con esa cédula' }
            return { error: error.message }
        }

        await supabase.from('audit_log').insert({
            usuario_id: user.id,
            accion: 'editar_vigilante',
            tabla: 'vigilantes',
            registro_id: vigilanteId,
            detalle: { nombre, cedula }
        })

        revalidatePath('/configuracion')
        return {}
    } catch (err: any) {
        return { error: err.message ?? 'Error inesperado al editar vigilante' }
    }
}

export async function eliminarVigilante(vigilanteId: string): Promise<{ error?: string }> {
    try {
        const { supabase, user } = await verificarAdmin()

        const { error } = await supabase
            .from('vigilantes')
            .delete()
            .eq('id', vigilanteId)

        if (error) return { error: error.message }

        await supabase.from('audit_log').insert({
            usuario_id: user.id,
            accion: 'eliminar_vigilante',
            tabla: 'vigilantes',
            registro_id: vigilanteId,
        })

        revalidatePath('/configuracion')
        return {}
    } catch (err: any) {
        return { error: err.message ?? 'Error inesperado al eliminar vigilante' }
    }
}

// Tema oscuro automático: horas (hora Colombia) en que cambia el tema para TODOS los usuarios.
// Los clientes conectados reciben el cambio al instante por Supabase Realtime (ver components/theme-sync.tsx).
export async function guardarTema(formData: FormData): Promise<{ error?: string }> {
    try {
        const { supabase, user } = await verificarAdmin()

        const oscuro = (formData.get('tema_oscuro_desde') as string)?.trim()
        const claro = (formData.get('tema_claro_desde') as string)?.trim()
        const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/

        if (!hhmm.test(oscuro ?? '') || !hhmm.test(claro ?? '')) return { error: 'Elige horas válidas.' }
        if (oscuro === claro) return { error: 'Las dos horas no pueden ser iguales.' }

        const { error } = await supabase
            .from('configuracion')
            .upsert({ id: 1, tema_oscuro_desde: oscuro, tema_claro_desde: claro }, { onConflict: 'id' })
        if (error) return { error: error.message }

        await supabase.from('audit_log').insert({
            usuario_id: user.id,
            accion: 'config_tema',
            tabla: 'configuracion',
            detalle: { tema_oscuro_desde: oscuro, tema_claro_desde: claro },
        })

        revalidatePath('/configuracion')
        return {}
    } catch (err: any) {
        return { error: err.message ?? 'No se pudo guardar el tema' }
    }
}

// Modo del tema para TODOS los usuarios: 'auto' (según las horas), 'claro' o 'oscuro' fijo.
// Requiere la columna `tema_modo` en la tabla `configuracion` (ver sql/tema_modo.sql).
export async function guardarModoTema(modo: string): Promise<{ error?: string }> {
    try {
        const { supabase, user } = await verificarAdmin()

        if (modo !== 'auto' && modo !== 'claro' && modo !== 'oscuro') return { error: 'Modo de tema no válido.' }

        const { error } = await supabase
            .from('configuracion')
            .upsert({ id: 1, tema_modo: modo }, { onConflict: 'id' })
        if (error) return { error: error.message }

        await supabase.from('audit_log').insert({
            usuario_id: user.id,
            accion: 'config_tema_modo',
            tabla: 'configuracion',
            detalle: { tema_modo: modo },
        })

        revalidatePath('/configuracion')
        return {}
    } catch (err: any) {
        return { error: err.message ?? 'No se pudo guardar el modo del tema' }
    }
}

// ═══════════════════════════════════════════════════════════════
//  SUPER CONFIGURACIÓN DEL ADMIN
// ═══════════════════════════════════════════════════════════════

type Res = { error?: string }

async function guardarEnConfig(campos: Record<string, any>, accion: string, detalle: Record<string, any>): Promise<Res> {
    try {
        const { supabase, user } = await verificarAdmin()
        const { error } = await supabase.from('configuracion').upsert({ id: 1, ...campos }, { onConflict: 'id' })
        if (error) return { error: error.message }
        await supabase.from('audit_log').insert({ usuario_id: user.id, accion, tabla: 'configuracion', detalle })
        revalidatePath('/configuracion')
        return {}
    } catch (err: any) {
        return { error: err.message ?? 'No se pudo guardar' }
    }
}

const texto = (v: any, max: number) => {
    const t = typeof v === 'string' ? v.trim().slice(0, max) : ''
    return t === '' ? null : t
}

// 1) Conjunto y recibo
export async function guardarConjunto(d: {
    nombre_condominio?: string; nombre_linea2?: string; nit?: string; direccion?: string
    telefono?: string; email_contacto?: string; mensaje_recibo?: string; logo_data?: string | null
}): Promise<Res> {
    const logo = d.logo_data ?? null
    if (logo !== null && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 90_000)) {
        return { error: 'El logo no es válido o es demasiado pesado. Usa una imagen PNG o JPG pequeña.' }
    }
    const campos = {
        nombre_condominio: texto(d.nombre_condominio, 80),
        nombre_linea2: texto(d.nombre_linea2, 80),
        nit: texto(d.nit, 40),
        direccion: texto(d.direccion, 120),
        telefono: texto(d.telefono, 40),
        email_contacto: texto(d.email_contacto, 120),
        mensaje_recibo: texto(d.mensaje_recibo, 200),
        logo_data: logo,
    }
    return guardarEnConfig(campos, 'config_conjunto', { ...campos, logo_data: logo ? '(imagen)' : null })
}

// 2) Tarifas y reglas de cobro
export async function guardarTarifasCompletas(d: {
    tarifa_carro: number; tarifa_moto: number; horas_gracia: number; intervalo_cobro: number
    tope_diario: number | null; redondeo: number; electricas_gratis: boolean
}): Promise<Res> {
    const ent = (v: any, min: number, max: number) => (Number.isInteger(v) && v >= min && v <= max ? v : null)
    const tarifa_carro = ent(d.tarifa_carro, 0, 10_000_000)
    const tarifa_moto = ent(d.tarifa_moto, 0, 10_000_000)
    const horas_gracia = ent(d.horas_gracia, 0, 72)
    const intervalo_cobro = ent(d.intervalo_cobro, 1, 168)
    const redondeo = ent(d.redondeo, 0, 100_000)
    const tope = d.tope_diario === null || d.tope_diario === 0 ? null : ent(d.tope_diario, 1, 10_000_000)
    if (tarifa_carro === null || tarifa_moto === null) return { error: 'Las tarifas deben ser números enteros iguales o mayores a 0.' }
    if (horas_gracia === null) return { error: 'Las horas gratis deben estar entre 0 y 72.' }
    if (intervalo_cobro === null) return { error: 'El bloque de cobro debe estar entre 1 y 168 horas.' }
    if (redondeo === null) return { error: 'El redondeo no es válido.' }
    if (d.tope_diario !== null && d.tope_diario !== 0 && tope === null) return { error: 'El tope diario no es válido.' }
    const campos = { tarifa_carro, tarifa_moto, horas_gracia, intervalo_cobro, tope_diario: tope, redondeo, electricas_gratis: d.electricas_gratis === true }
    return guardarEnConfig(campos, 'config_tarifas', campos)
}

// 4) Permisos del vigilante
export async function guardarPermisos(valores: Record<string, boolean>): Promise<Res> {
    const vigilante: Record<string, boolean> = {}
    for (const p of PERMISOS) vigilante[p.clave as ClavePermiso] = valores[p.clave] === true
    return guardarEnConfig({ permisos: { vigilante } }, 'config_permisos', { vigilante })
}

// 5) Alertas
export async function guardarAlertas(reglas: any): Promise<Res> {
    const r = normalizarAlertas(reglas)
    return guardarEnConfig({ alertas: r }, 'config_alertas', r)
}

// 6) Seguridad
export async function guardarSeguridad(d: any): Promise<Res> {
    const r = normalizarSeguridad(d)
    return guardarEnConfig({ seguridad: r }, 'config_seguridad', r)
}

// 8) Impresión
export async function guardarImpresion(d: any): Promise<Res> {
    const r = normalizarImpresion(d)
    return guardarEnConfig({ impresion: r }, 'config_impresion', r)
}

// 10) Capacidad
export async function guardarCapacidad(d: any): Promise<Res> {
    const r = normalizarCapacidad(d)
    return guardarEnConfig({ capacidad: r }, 'config_capacidad', r)
}

// 11) Color de marca
export async function guardarMarca(clave: string): Promise<Res> {
    if (!PRESETS_MARCA.some(p => p.clave === clave)) return { error: 'Color no válido.' }
    return guardarEnConfig({ color_marca: clave }, 'config_marca', { color_marca: clave })
}

// 3) Personal: turnos, estado y actividad
export async function guardarTurnoVigilante(
    id: string, turno_inicio: string | null, turno_fin: string | null, dias_turno: number[],
): Promise<Res> {
    try {
        const { supabase, user } = await verificarAdmin()
        const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/
        if ((turno_inicio && !hhmm.test(turno_inicio)) || (turno_fin && !hhmm.test(turno_fin))) return { error: 'Horas de turno no válidas.' }
        if (!!turno_inicio !== !!turno_fin) return { error: 'Indica la hora de inicio y la de fin del turno.' }
        const dias = [...new Set((dias_turno || []).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))]
        const { error } = await supabase.from('vigilantes').update({ turno_inicio, turno_fin, dias_turno: dias }).eq('id', id)
        if (error) return { error: error.message }
        await supabase.from('audit_log').insert({
            usuario_id: user.id, accion: 'turno_vigilante', tabla: 'vigilantes', registro_id: id,
            detalle: { turno_inicio, turno_fin, dias_turno: dias },
        })
        revalidatePath('/configuracion')
        return {}
    } catch (err: any) {
        return { error: err.message ?? 'No se pudo guardar el turno' }
    }
}

export async function cambiarEstadoVigilante(id: string, activo: boolean): Promise<Res> {
    try {
        const { supabase, user } = await verificarAdmin()
        const { error } = await supabase.from('vigilantes').update({ activo }).eq('id', id)
        if (error) return { error: error.message }
        await supabase.from('audit_log').insert({
            usuario_id: user.id, accion: activo ? 'activar_vigilante' : 'desactivar_vigilante',
            tabla: 'vigilantes', registro_id: id,
        })
        revalidatePath('/configuracion')
        return {}
    } catch (err: any) {
        return { error: err.message ?? 'No se pudo cambiar el estado' }
    }
}

/** Última vez que cada vigilante registró una entrada o una salida */
export async function getActividadVigilantes(): Promise<Record<string, string>> {
    const { supabase } = await verificarAdmin()
    const [ent, sal] = await Promise.all([
        supabase.from('registros').select('vigilante_entrada_id, fecha_entrada').not('vigilante_entrada_id', 'is', null)
            .order('fecha_entrada', { ascending: false }).limit(400),
        supabase.from('registros').select('vigilante_salida_id, fecha_salida').not('vigilante_salida_id', 'is', null)
            .order('fecha_salida', { ascending: false }).limit(400),
    ])
    const ultimo: Record<string, string> = {}
    for (const r of ent.data ?? []) if (r.vigilante_entrada_id && (!ultimo[r.vigilante_entrada_id] || r.fecha_entrada > ultimo[r.vigilante_entrada_id])) ultimo[r.vigilante_entrada_id] = r.fecha_entrada
    for (const r of sal.data ?? []) if (r.vigilante_salida_id && r.fecha_salida && (!ultimo[r.vigilante_salida_id] || r.fecha_salida > ultimo[r.vigilante_salida_id])) ultimo[r.vigilante_salida_id] = r.fecha_salida
    return ultimo
}

// 6) Cuentas de acceso (admin): listar y cambiar contraseña
export async function listarCuentas(): Promise<{ cuentas: { id: string; cedula: string; nombre: string; rol: string; ultimo_acceso: string | null }[]; error?: string }> {
    try {
        const { supabase } = await verificarAdmin()
        const { data, error } = await supabase.rpc('admin_listar_cuentas')
        if (error) return { cuentas: [], error: error.message }
        return { cuentas: (data ?? []) as any }
    } catch (err: any) {
        return { cuentas: [], error: err.message ?? 'No se pudieron cargar las cuentas' }
    }
}

export async function cambiarPasswordCuenta(id: string, password: string): Promise<Res> {
    try {
        const { supabase, user } = await verificarAdmin()
        if (!password || password.length < 8) return { error: 'La contraseña debe tener al menos 8 caracteres.' }
        const { error } = await supabase.rpc('admin_cambiar_password', { p_id: id, p_password: password })
        if (error) return { error: error.message }
        await supabase.from('audit_log').insert({
            usuario_id: user.id, accion: 'cambiar_password', tabla: 'perfiles', registro_id: id,
        })
        return {}
    } catch (err: any) {
        return { error: err.message ?? 'No se pudo cambiar la contraseña' }
    }
}

// 7) Auditoría
export type FilaAuditoria = {
    id: number; created_at: string; accion: string; tabla: string | null
    registro_id: string | null; detalle: any; usuario_id: string | null; usuario_nombre: string
}
export async function getAuditoria(filtros: { accion?: string; desde?: string; hasta?: string; pagina?: number }): Promise<{
    filas: FilaAuditoria[]; total: number; acciones: string[]; error?: string
}> {
    try {
        const { supabase } = await verificarAdmin()
        const porPagina = 40
        const pagina = Math.max(0, filtros.pagina ?? 0)
        let q = supabase.from('audit_log').select('*', { count: 'exact' }).order('created_at', { ascending: false })
        if (filtros.accion) q = q.eq('accion', filtros.accion)
        if (filtros.desde) q = q.gte('created_at', `${filtros.desde}T00:00:00-05:00`)
        if (filtros.hasta) q = q.lte('created_at', `${filtros.hasta}T23:59:59.999-05:00`)
        const { data, count, error } = await q.range(pagina * porPagina, pagina * porPagina + porPagina - 1)
        if (error) return { filas: [], total: 0, acciones: [], error: error.message }

        const ids = [...new Set((data ?? []).map((r: any) => r.usuario_id).filter(Boolean))]
        const nombres: Record<string, string> = {}
        if (ids.length) {
            const { data: n } = await supabase.rpc('nombres_usuarios', { p_ids: ids })
            for (const x of (n ?? []) as any[]) nombres[x.id] = x.nombre
        }
        const { data: ac } = await supabase.from('audit_log').select('accion').order('created_at', { ascending: false }).limit(3000)
        const acciones = [...new Set((ac ?? []).map((a: any) => a.accion as string))].sort()
        return {
            filas: (data ?? []).map((r: any) => ({ ...r, usuario_nombre: nombres[r.usuario_id] || 'Sistema' })),
            total: count ?? 0, acciones,
        }
    } catch (err: any) {
        return { filas: [], total: 0, acciones: [], error: err.message ?? 'No se pudo cargar la auditoría' }
    }
}

// 9) Datos: exportar, importar y limpiar
export async function exportarDatos(tipo: 'apartamentos' | 'vehiculos' | 'registros', desde?: string, hasta?: string): Promise<{ filas: Record<string, any>[]; error?: string }> {
    try {
        const { supabase } = await verificarAdmin()
        const out: Record<string, any>[] = []
        const LOTE = 1000
        for (let pag = 0; pag < 20; pag++) {
            let q: any
            if (tipo === 'apartamentos') q = supabase.from('apartamentos').select('torre, numero, titular_nombre, titular_telefono, titular_tipo, miembros').order('torre').order('numero')
            else if (tipo === 'vehiculos') q = supabase.from('vehiculos_residentes').select('torre, numero, placa, descripcion, tipo_vehiculo, relacion, activo').order('torre').order('numero')
            else {
                q = supabase.from('registros')
                    .select('numero_recibo, placa, tipo_vehiculo, visita_a, fecha_entrada, fecha_salida, estado_registro, estado_pago, valor_cobrado, motivo_pendiente')
                    .order('fecha_entrada', { ascending: false })
                if (desde) q = q.gte('fecha_entrada', `${desde}T00:00:00-05:00`)
                if (hasta) q = q.lte('fecha_entrada', `${hasta}T23:59:59.999-05:00`)
            }
            const { data, error } = await q.range(pag * LOTE, pag * LOTE + LOTE - 1)
            if (error) return { filas: [], error: error.message }
            out.push(...(data ?? []))
            if (!data || data.length < LOTE) break
        }
        return { filas: out }
    } catch (err: any) {
        return { filas: [], error: err.message ?? 'No se pudo exportar' }
    }
}

const TORRES_VALIDAS = ['1', '5', '6', '7', '8']
function aptoValido(torre: string, numero: string) {
    if (torre === '1') return ['101', '102', '103', '104', '105'].includes(numero)
    return /^[1-6]0[1-4]$/.test(numero)
}

export type FilaImportAptos = { torre: string; numero: string; titular_nombre: string; titular_telefono?: string; titular_tipo?: string }
export async function importarApartamentos(filas: FilaImportAptos[]): Promise<{ creados: number; actualizados: number; errores: string[]; error?: string }> {
    try {
        const { supabase, user } = await verificarAdmin()
        if (!Array.isArray(filas) || filas.length === 0) return { creados: 0, actualizados: 0, errores: [], error: 'No hay filas para importar.' }
        if (filas.length > 500) return { creados: 0, actualizados: 0, errores: [], error: 'Máximo 500 filas por importación.' }

        const errores: string[] = []
        const validas: any[] = []
        filas.forEach((f, i) => {
            const n = i + 2 // fila del archivo (la 1 es el encabezado)
            const torre = String(f.torre ?? '').trim(), numero = String(f.numero ?? '').trim()
            const nombre = String(f.titular_nombre ?? '').trim()
            if (!TORRES_VALIDAS.includes(torre) || !aptoValido(torre, numero)) return void errores.push(`Fila ${n}: apartamento ${torre || '?'}-${numero || '?'} no existe.`)
            if (nombre.length < 3) return void errores.push(`Fila ${n}: falta el nombre del titular.`)
            const tipo = String(f.titular_tipo ?? '').toLowerCase().startsWith('arr') ? 'arrendatario' : 'propietario'
            validas.push({ torre, numero, titular_nombre: nombre.slice(0, 120), titular_telefono: String(f.titular_telefono ?? '').trim().slice(0, 30) || null, titular_tipo: tipo })
        })
        if (validas.length === 0) return { creados: 0, actualizados: 0, errores }

        const { data: existentes } = await supabase.from('apartamentos').select('torre, numero')
        const claves = new Set((existentes ?? []).map((a: any) => `${a.torre}-${a.numero}`))
        const ahora = new Date().toISOString()
        // Los apartamentos que ya existen conservan sus familiares; los nuevos arrancan sin familiares
        const filasDb = validas.map(v => (claves.has(`${v.torre}-${v.numero}`) ? { ...v, updated_at: ahora } : { ...v, miembros: [], updated_at: ahora }))
        const { error } = await supabase.from('apartamentos').upsert(filasDb, { onConflict: 'torre,numero' })
        if (error) return { creados: 0, actualizados: 0, errores, error: error.message }

        const actualizados = validas.filter(v => claves.has(`${v.torre}-${v.numero}`)).length
        await supabase.from('audit_log').insert({
            usuario_id: user.id, accion: 'importar_apartamentos', tabla: 'apartamentos',
            detalle: { filas: validas.length, actualizados, errores: errores.length },
        })
        revalidatePath('/residentes')
        return { creados: validas.length - actualizados, actualizados, errores }
    } catch (err: any) {
        return { creados: 0, actualizados: 0, errores: [], error: err.message ?? 'No se pudo importar' }
    }
}

export type FilaImportVeh = { torre: string; numero: string; placa: string; tipo?: string; marca?: string; color?: string; relacion?: string }
export async function importarVehiculos(filas: FilaImportVeh[]): Promise<{ creados: number; errores: string[]; error?: string }> {
    try {
        const { supabase, user } = await verificarAdmin()
        if (!Array.isArray(filas) || filas.length === 0) return { creados: 0, errores: [], error: 'No hay filas para importar.' }
        if (filas.length > 300) return { creados: 0, errores: [], error: 'Máximo 300 vehículos por importación.' }

        const { data: ya } = await supabase.from('vehiculos_residentes').select('placa').eq('activo', true)
        const placas = new Set((ya ?? []).map((v: any) => String(v.placa).toUpperCase()))
        const errores: string[] = []
        let creados = 0

        for (let i = 0; i < filas.length; i++) {
            const f = filas[i], n = i + 2
            const torre = String(f.torre ?? '').trim(), numero = String(f.numero ?? '').trim()
            const placa = String(f.placa ?? '').toUpperCase().replace(/\s+/g, '').trim()
            if (!TORRES_VALIDAS.includes(torre) || !aptoValido(torre, numero)) { errores.push(`Fila ${n}: apartamento ${torre || '?'}-${numero || '?'} no existe.`); continue }
            if (!/^[A-Z0-9-]{4,10}$/.test(placa)) { errores.push(`Fila ${n}: placa «${f.placa ?? ''}» no es válida.`); continue }
            if (placas.has(placa)) { errores.push(`Fila ${n}: la placa ${placa} ya está registrada.`); continue }
            const t = String(f.tipo ?? '').toLowerCase()
            const tipo_vehiculo = t.startsWith('mot') ? 'moto' : t.startsWith('bic') ? 'bicicleta' : 'carro'
            const relacion = String(f.relacion ?? '').toLowerCase().startsWith('arr') ? 'arrendatario' : 'propietario'
            const descripcion = `${String(f.marca ?? '').trim()} ${String(f.color ?? '').trim()}`.trim().slice(0, 80) || null

            const { data: ins, error } = await supabase.from('vehiculos_residentes')
                .insert({ torre, numero, placa, descripcion, tipo_vehiculo, relacion, activo: true }).select('id').single()
            if (error || !ins) { errores.push(`Fila ${n}: ${error?.message ?? 'no se pudo crear'}`); continue }
            const { error: qrError } = await supabase.from('codigos_qr').insert({
                codigo: randomBytes(24).toString('hex'), tipo: 'propietario',
                apartamento_torre: torre, apartamento_numero: numero, vehiculo_id: ins.id,
                placa, tipo_vehiculo, generado_por: user.id, activo: true,
            })
            if (qrError) errores.push(`Fila ${n}: se creó ${placa} pero no su QR (${qrError.message}).`)
            placas.add(placa)
            creados++
        }
        await supabase.from('audit_log').insert({
            usuario_id: user.id, accion: 'importar_vehiculos', tabla: 'vehiculos_residentes',
            detalle: { creados, errores: errores.length },
        })
        revalidatePath('/vehiculos')
        return { creados, errores }
    } catch (err: any) {
        return { creados: 0, errores: [], error: err.message ?? 'No se pudo importar' }
    }
}

/** Cuenta (y opcionalmente borra) los registros finalizados anteriores a una fecha */
export async function limpiarRegistros(antesDe: string, confirmacion: string | null): Promise<{ cantidad: number; accesosQr: number; error?: string }> {
    try {
        const { supabase, user } = await verificarAdmin()
        if (!/^\d{4}-\d{2}-\d{2}$/.test(antesDe)) return { cantidad: 0, accesosQr: 0, error: 'Elige una fecha válida.' }
        const limite = `${antesDe}T00:00:00-05:00`
        const hoyCol = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10)
        if (antesDe >= hoyCol) return { cantidad: 0, accesosQr: 0, error: 'La fecha debe ser anterior a hoy. Los registros de hoy no se pueden limpiar.' }

        const regs = supabase.from('registros').select('id', { count: 'exact', head: true }).eq('estado_registro', 'finalizado').lt('fecha_salida', limite)
        const accs = supabase.from('accesos_qr').select('id', { count: 'exact', head: true }).lt('fecha_acceso', limite)
        const [{ count: nRegs }, { count: nAccs }] = await Promise.all([regs, accs])

        if (confirmacion === null) return { cantidad: nRegs ?? 0, accesosQr: nAccs ?? 0 } // solo contar
        if (confirmacion !== 'ELIMINAR') return { cantidad: 0, accesosQr: 0, error: 'Escribe ELIMINAR para confirmar.' }

        const d1 = await supabase.from('registros').delete().eq('estado_registro', 'finalizado').lt('fecha_salida', limite)
        if (d1.error) return { cantidad: 0, accesosQr: 0, error: d1.error.message }
        const d2 = await supabase.from('accesos_qr').delete().lt('fecha_acceso', limite)
        if (d2.error) return { cantidad: nRegs ?? 0, accesosQr: 0, error: `Se borraron los registros, pero no los accesos QR: ${d2.error.message}` }

        await supabase.from('audit_log').insert({
            usuario_id: user.id, accion: 'limpiar_datos', tabla: 'registros',
            detalle: { antes_de: antesDe, registros: nRegs ?? 0, accesos_qr: nAccs ?? 0 },
        })
        revalidatePath('/historial'); revalidatePath('/reportes')
        return { cantidad: nRegs ?? 0, accesosQr: nAccs ?? 0 }
    } catch (err: any) {
        return { cantidad: 0, accesosQr: 0, error: err.message ?? 'No se pudo limpiar' }
    }
}
