'use server'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

export async function guardarApartamento(payload: any) {
    const supabase = await createClient()

    // El UPSERT es mágico: Si el apto ya existe, lo actualiza. Si no, lo crea.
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