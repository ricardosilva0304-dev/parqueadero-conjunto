'use server'

import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

// Cliente admin para operaciones sobre perfiles que RLS bloquearía
const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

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

    const { error } = await supabase
        .from('configuracion')
        .update({ tarifa_carro, tarifa_moto })
        .eq('id', 1)

    if (error) throw new Error(error.message)

    await supabase.from('audit_log').insert({
        usuario_id: user.id,
        accion: 'config_tarifas',
        tabla: 'configuracion',
        detalle: { tarifa_carro, tarifa_moto }
    })

    revalidatePath('/configuracion')
}

export async function crearVigilante(formData: FormData) {
    const { supabase, user } = await verificarAdmin()

    const cedula = (formData.get('cedula') as string)?.trim()
    const nombre = (formData.get('nombre') as string)?.trim()

    if (!cedula || !/^\d{5,12}$/.test(cedula)) throw new Error('Cédula inválida')
    if (!nombre || nombre.length < 3) throw new Error('Nombre inválido')

    // Usar admin para saltarse RLS en perfiles
    const { error } = await supabaseAdmin.from('perfiles').insert({
        cedula,
        nombre,
        rol: 'vigilante'
    })

    if (error) throw new Error(error.message)

    await supabase.from('audit_log').insert({
        usuario_id: user.id,
        accion: 'crear_vigilante',
        tabla: 'perfiles',
        detalle: { cedula, nombre }
    })

    revalidatePath('/configuracion')
}

export async function editarVigilante(vigilanteId: string, formData: FormData) {
    const { supabase, user } = await verificarAdmin()

    const nombre = (formData.get('nombre') as string)?.trim()
    const cedula = (formData.get('cedula') as string)?.trim()

    if (!nombre || nombre.length < 3) throw new Error('Nombre inválido')
    if (!cedula || !/^\d{5,12}$/.test(cedula)) throw new Error('Cédula inválida')

    // Usar admin para saltarse RLS en perfiles
    const { error } = await supabaseAdmin
        .from('perfiles')
        .update({ nombre, cedula })
        .eq('id', vigilanteId)

    if (error) throw new Error(error.message)

    await supabase.from('audit_log').insert({
        usuario_id: user.id,
        accion: 'editar_vigilante',
        tabla: 'perfiles',
        registro_id: vigilanteId,
        detalle: { nombre, cedula }
    })

    revalidatePath('/configuracion')
}

export async function eliminarVigilante(vigilanteId: string) {
    const { supabase, user } = await verificarAdmin()

    // Usar admin para saltarse RLS en perfiles
    const { error } = await supabaseAdmin
        .from('perfiles')
        .delete()
        .eq('id', vigilanteId)

    if (error) throw new Error(error.message)

    await supabase.from('audit_log').insert({
        usuario_id: user.id,
        accion: 'eliminar_vigilante',
        tabla: 'perfiles',
        registro_id: vigilanteId,
    })

    revalidatePath('/configuracion')
}