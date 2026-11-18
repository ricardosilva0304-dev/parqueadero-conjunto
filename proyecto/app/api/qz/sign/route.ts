import { NextResponse } from 'next/server'
import { createSign } from 'crypto'
import { createClient } from '@/lib/supabase/server'

// Firma los mensajes de QZ Tray (RSA-SHA512) con la llave privada guardada
// SOLO en el servidor (variable QZ_PRIVATE_KEY, sin prefijo NEXT_PUBLIC_).
// Requiere una sesión iniciada para que nadie más pueda pedir firmas.
export const runtime = 'nodejs'

export async function POST(req: Request) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

    const llave = process.env.QZ_PRIVATE_KEY?.replace(/\\n/g, '\n')
    if (!llave) return NextResponse.json({ error: 'Firma no configurada' }, { status: 501 })

    let mensaje: unknown
    try { ({ message: mensaje } = await req.json()) } catch { /* cuerpo inválido */ }
    if (typeof mensaje !== 'string' || mensaje.length === 0 || mensaje.length > 20000) {
        return NextResponse.json({ error: 'Mensaje inválido' }, { status: 400 })
    }

    try {
        const firmador = createSign('RSA-SHA512')
        firmador.update(mensaje)
        firmador.end()
        return NextResponse.json({ signature: firmador.sign(llave, 'base64') })
    } catch {
        return NextResponse.json({ error: 'No se pudo firmar' }, { status: 500 })
    }
}