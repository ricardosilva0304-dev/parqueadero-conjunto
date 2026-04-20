'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

async function verificarAdmin() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('No autenticado')
    const { data } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
    if (data?.rol !== 'admin') throw new Error('Solo el administrador puede modificar vehículos.')
    return supabase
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
    const supabase = await verificarAdmin()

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
    } else {
        const { error } = await supabase
            .from('vehiculos_residentes')
            .insert({ ...data, activo: true })
        if (error) throw new Error(error.message)
    }

    revalidatePath('/vehiculos')
}

export async function eliminarVehiculo(id: string) {
    const supabase = await verificarAdmin()
    const { error } = await supabase
        .from('vehiculos_residentes')
        .delete()
        .eq('id', id)
    if (error) throw new Error(error.message)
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
        .order('torre').order('numero').order('placa')

    if (filtros?.torre) query = query.eq('torre', filtros.torre)
    if (filtros?.numero) query = query.eq('numero', filtros.numero)
    if (filtros?.tipo && filtros.tipo !== 'todos') query = query.eq('tipo_vehiculo', filtros.tipo)
    if (filtros?.relacion && filtros.relacion !== 'todos') query = query.eq('relacion', filtros.relacion)
    if (filtros?.placa?.trim()) query = query.ilike('placa', `%${filtros.placa.trim()}%`)

    const { data, error } = await query
    if (error) throw new Error(error.message)
    return data || []
}