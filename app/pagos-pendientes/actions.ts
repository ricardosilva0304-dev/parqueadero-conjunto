'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'

async function verificarAdmin() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')
    const { data } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
    if (data?.rol !== 'admin') redirect('/')
    return { supabase, user }
}

export async function getPagosPendientes() {
    const { supabase } = await verificarAdmin()

    const { data, error } = await supabase
        .from('registros')
        .select('*')
        .eq('estado_registro', 'finalizado')
        .eq('estado_pago', 'pendiente')
        .order('fecha_salida', { ascending: false })

    if (error) throw new Error(error.message)

    // Obtener nombres de vigilantes
    const ids = [...new Set((data || []).map(r => r.registrado_por).filter(Boolean))]
    let vigilantesMap: Record<string, string> = {}
    if (ids.length > 0) {
        const { data: perfiles } = await supabase.from('perfiles').select('id, nombre').in('id', ids)
        if (perfiles) vigilantesMap = Object.fromEntries(perfiles.map(p => [p.id, p.nombre]))
    }

    return (data || []).map(r => ({
        ...r,
        vigilante_nombre: r.registrado_por ? vigilantesMap[r.registrado_por] || '—' : '—'
    }))
}

export async function marcarComoPagado(id: string) {
    const { supabase } = await verificarAdmin()

    const { error } = await supabase
        .from('registros')
        .update({
            estado_pago: 'pagado',
            pagado_en: new Date().toISOString(),
        })
        .eq('id', id)

    if (error) throw new Error(error.message)
    revalidatePath('/pagos-pendientes')
}