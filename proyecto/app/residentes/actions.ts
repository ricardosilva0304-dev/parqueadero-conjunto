'use server'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

// ✅ FIX: verificarAdmin ahora devuelve { supabase, user } en lugar de
// solo supabase, para poder registrar quién hizo cada cambio en audit_log.
async function verificarAdmin() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('No autenticado')
    const { data: perfil } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
    if (perfil?.rol !== 'admin') throw new Error('Solo el administrador puede modificar propietarios.')
    return { supabase, user }
}

export async function guardarApartamento(payload: any) {
    const { supabase, user } = await verificarAdmin()

    const { error } = await supabase.from('apartamentos').upsert({
        torre: payload.torre,
        numero: payload.numero,
        titular_nombre: payload.titular_nombre,
        titular_telefono: payload.titular_telefono,
        titular_tipo: payload.titular_tipo,
        miembros: payload.miembros,
        updated_at: new Date().toISOString()
    }, { onConflict: 'torre,numero' })

    if (error) throw new Error(error.message)

    // ✅ FIX: audit log en creación/edición de apartamento
    try {
        await supabase.from('audit_log').insert({
            usuario_id: user.id,
            accion: 'guardar_apartamento',
            tabla: 'apartamentos',
            detalle: {
                torre: payload.torre,
                numero: payload.numero,
                titular_nombre: payload.titular_nombre,
                titular_tipo: payload.titular_tipo,
            },
        })
    } catch (_) { }

    revalidatePath('/residentes')
}
