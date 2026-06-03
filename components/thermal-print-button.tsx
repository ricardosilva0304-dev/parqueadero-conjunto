'use client'
// ─────────────────────────────────────────────────────────────
// components/thermal-print-button.tsx
//
// Botón que imprime el recibo directamente en la impresora
// térmica vía QZ Tray + ESC/POS.
// Si QZ Tray no está disponible, cae automáticamente al
// método de impresión del navegador (window.print).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { Printer, Loader2, AlertTriangle } from 'lucide-react'
import { generarBytesRecibo, type DatosRecibo } from '@/lib/escpos'
import { imprimirRecibo } from '@/lib/qztray'

interface Props {
    datos: DatosRecibo
    /** Nombre exacto de la impresora en Windows. Si se omite usa la predeterminada. */
    impresora?: string
    /** Fallback: función que ejecuta window.print() */
    onFallback?: () => void
    className?: string
}

type Estado = 'idle' | 'imprimiendo' | 'ok' | 'error' | 'fallback'

export default function ThermalPrintButton({
    datos, impresora, onFallback, className = ''
}: Props) {
    const [estado, setEstado] = useState<Estado>('idle')
    const [mensaje, setMensaje] = useState('')

    const handleImprimir = async () => {
        setEstado('imprimiendo')
        setMensaje('')

        try {
            const bytes = generarBytesRecibo(datos)
            await imprimirRecibo(bytes, impresora)
            setEstado('ok')
            // Volver a idle después de 3 segundos
            setTimeout(() => setEstado('idle'), 3000)
        } catch (err: any) {
            // Si QZ Tray no está disponible, hacer fallback a window.print
            if (err?.message?.includes('QZ Tray')) {
                setEstado('fallback')
                setMensaje('QZ Tray no detectado — usando impresión del navegador')
                setTimeout(() => {
                    onFallback?.()
                    setEstado('idle')
                    setMensaje('')
                }, 1500)
            } else {
                setEstado('error')
                setMensaje(err?.message || 'Error al imprimir')
                setTimeout(() => setEstado('idle'), 4000)
            }
        }
    }

    const base = `flex items-center justify-center gap-2 rounded-xl font-semibold
    text-sm transition-all active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed`

    // Estilos por estado
    const estilos: Record<Estado, string> = {
        idle: 'bg-gray-900 text-white hover:bg-gray-800',
        imprimiendo: 'bg-gray-700 text-white cursor-wait',
        ok: 'bg-emerald-600 text-white',
        error: 'bg-red-600 text-white',
        fallback: 'bg-amber-500 text-white',
    }

    const iconos: Record<Estado, React.ReactNode> = {
        idle: <Printer size={17} />,
        imprimiendo: <Loader2 size={17} className="animate-spin" />,
        ok: <Printer size={17} />,
        error: <AlertTriangle size={17} />,
        fallback: <Printer size={17} />,
    }

    const textos: Record<Estado, string> = {
        idle: 'Imprimir recibo',
        imprimiendo: 'Imprimiendo...',
        ok: '¡Impreso!',
        error: 'Error',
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
          ${estado === 'error' ? 'text-red-500' : 'text-amber-600'}`}>
                    {mensaje}
                </p>
            )}

            {/* Indicador de modo */}
            <p className="text-[10px] text-center text-gray-300">
                Impresión directa vía QZ Tray · Térmica
            </p>
        </div>
    )
}