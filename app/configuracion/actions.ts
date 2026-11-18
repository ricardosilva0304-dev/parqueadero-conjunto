'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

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
