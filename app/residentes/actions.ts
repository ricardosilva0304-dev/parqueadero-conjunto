'use server'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

async function verificarAdmin() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('No autenticado')
    const { data: perfil } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
    if (perfil?.rol !== 'admin') throw new Error('Solo el administrador puede modificar propietarios.')
    return supabase
}

export async function guardarApartamento(payload: any) {
    const supabase = await verificarAdmin() // bloquea si no es admin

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
    revalidatePath('/residentes')
}