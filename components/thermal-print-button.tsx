'use client'
// ─────────────────────────────────────────────────────────────
// components/thermal-print-button.tsx
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { Printer, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { generarBytesRecibo, type DatosRecibo } from '@/lib/escpos'
import { imprimirRecibo, obtenerImpresoras } from '@/lib/qztray'

interface Props {
    datos: DatosRecibo
    /** Nombre exacto de la impresora. Si se omite, se detecta automáticamente. */
    impresora?: string
    /** Fallback: función que ejecuta window.print() */
    onFallback?: () => void
    className?: string
}

type Estado = 'idle' | 'imprimiendo' | 'ok' | 'error' | 'fallback'

export default function ThermalPrintButton({
    datos, impresora: impresoraFija, onFallback, className = ''
}: Props) {
    const [estado, setEstado] = useState<Estado>('idle')
    const [mensaje, setMensaje] = useState('')
    const [impresoraDetectada, setImpresoraDetectada] = useState<string | null>(null)

    const handleImprimir = async () => {
        setEstado('imprimiendo')
        setMensaje('')

        try {
            const bytes = generarBytesRecibo(datos)

            // Si no hay impresora fija configurada, obtener la lista
            // para mostrar cuál se usó en el mensaje de éxito.
            let nombreFinal = impresoraFija
            if (!nombreFinal && !impresoraDetectada) {
                try {
                    const lista = await obtenerImpresoras()
                    if (lista.length > 0) {
                        const palabrasClave = ['thermal', 'pos', '80', 'dig', 'receipt', 'recibo', 'epson', 'star']
                        const candidata = lista.find(n =>
                            palabrasClave.some(k => n.toLowerCase().includes(k))
                        )
                        nombreFinal = candidata ?? lista[0]
                        setImpresoraDetectada(nombreFinal ?? null)
                    }
                } catch {
                    // imprimirRecibo() hará su propia detección
                }
            } else {
                nombreFinal = impresoraFija ?? impresoraDetectada ?? undefined
            }

            await imprimirRecibo(bytes, nombreFinal)
            setEstado('ok')
            setMensaje(nombreFinal ? `Enviado a: ${nombreFinal}` : '')
            setTimeout(() => { setEstado('idle'); setMensaje('') }, 3500)
        } catch (err: any) {
            const msg: string = err?.message ?? ''

            // QZ Tray no instalado/corriendo → fallback a window.print
            if (
                msg.includes('QZ Tray') ||
                msg.includes('Unable to establish') ||
                msg.includes('websocket') ||
                msg.includes('connect')
            ) {
                setEstado('fallback')
                setMensaje('QZ Tray no detectado — usando impresión del navegador')
                setTimeout(() => {
                    onFallback?.()
                    setEstado('idle')
                    setMensaje('')
                }, 1500)
                return
            }

            // Error conocido de impresora no encontrada
            if (msg.includes('printer') || msg.includes('impresora')) {
                setEstado('error')
                setMensaje('No se encontró impresora. Verifica que esté encendida y conectada.')
                setTimeout(() => { setEstado('idle'); setMensaje('') }, 5000)
                return
            }

            // Cualquier otro error
            setEstado('error')
            setMensaje(msg || 'Error al imprimir')
            setTimeout(() => { setEstado('idle'); setMensaje('') }, 5000)
        }
    }

    const base = `flex items-center justify-center gap-2 rounded-xl font-semibold
    text-sm transition-all active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed`

    const estilos: Record<Estado, string> = {
        idle: 'bg-strong text-white hover:bg-strong-2',
        imprimiendo: 'bg-strong-2 text-white cursor-wait',
        ok: 'bg-emerald-600 text-white',
        error: 'bg-red-600 text-white',
        fallback: 'bg-amber-500 text-white',
    }

    const iconos: Record<Estado, React.ReactNode> = {
        idle: <Printer size={17} />,
        imprimiendo: <Loader2 size={17} className="animate-spin" />,
        ok: <CheckCircle2 size={17} />,
        error: <AlertTriangle size={17} />,
        fallback: <Printer size={17} />,
    }

    const textos: Record<Estado, string> = {
        idle: 'Imprimir recibo',
        imprimiendo: 'Imprimiendo...',
        ok: '¡Impreso!',
        error: 'Error al imprimir',
        fallback: 'Abriendo navegador...',
    }

    return (
        <div className="w-full space-y-1.5">
            <button
                onClick={handleImprimir}
                disabled={estado === 'imprimiendo'}
                className={`${base} ${estilos[estado]} ${className} w-full py-3.5`}
            >
                {iconos[estado]}
                {textos[estado]}
            </button>

            {mensaje && (
                <p className={`text-xs text-center px-2 leading-snug
                    ${estado === 'error' ? 'text-red-500'
                        : estado === 'ok' ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'}`}>
                    {mensaje}
                </p>
            )}

            {/* Indicador: muestra la impresora detectada o el modo */}
            <p className="text-[10px] text-center text-gray-300">
                {impresoraFija
                    ? `Impresora: ${impresoraFija}`
                    : impresoraDetectada
                        ? `Impresora: ${impresoraDetectada}`
                        : 'Impresión directa vía QZ Tray · Térmica'
                }
            </p>
        </div>
    )
}