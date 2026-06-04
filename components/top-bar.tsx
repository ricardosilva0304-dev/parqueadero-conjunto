'use client'

import { useEffect, useState } from 'react'
import { Car, Menu } from 'lucide-react'

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// Colombia es UTC-5 fijo. Calculamos la hora manualmente para no depender
// de la zona horaria del navegador (que puede estar en cualquier ciudad).
const COL_OFFSET_MS = -5 * 60 * 60 * 1000

function getNowColombia(): Date {
    return new Date(Date.now() + COL_OFFSET_MS)
}

export function TopBar({ titulo }: { titulo: string }) {
    const [ahora, setAhora] = useState<Date | null>(null)

    useEffect(() => {
        setAhora(getNowColombia())
        const t = setInterval(() => setAhora(getNowColombia()), 1000)
        return () => clearInterval(t)
    }, [])

    // Usamos métodos UTC porque el Date ya fue desplazado al offset de Colombia
    const hora = ahora
        ? (() => {
            let h = ahora.getUTCHours()
            const min = String(ahora.getUTCMinutes()).padStart(2, '0')
            const sec = String(ahora.getUTCSeconds()).padStart(2, '0')
            const ampm = h >= 12 ? 'p. m.' : 'a. m.'
            h = h % 12 || 12
            return `${h}:${min}:${sec} ${ampm}`
        })()
        : '--:--:-- --'

    const fecha = ahora
        ? `${DIAS[ahora.getUTCDay()]}, ${ahora.getUTCDate()} ${MESES[ahora.getUTCMonth()]}. ${ahora.getUTCFullYear()}`
        : ''

    const abrirSidebar = () => window.dispatchEvent(new CustomEvent('sidebar:open'))

    return (
        <>
            {/* Topbar móvil — visible solo en < lg */}
            <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between h-14 bg-[#0a0a0a] px-4 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-7 h-7 bg-white rounded-md flex items-center justify-center shrink-0">
                        <Car size={14} className="text-black" />
                    </div>
                    <div className="min-w-0">
                        <p className="font-bold text-white text-xs leading-tight">Agrupación Residencial</p>
                        <p className="font-bold text-white/60 text-[10px] leading-tight truncate">El Parque de las Flores</p>
                    </div>
                </div>
                <button
                    onClick={abrirSidebar}
                    className="p-2 text-white/70 hover:text-white shrink-0 ml-2"
                    aria-label="Abrir menú"
                >
                    <Menu size={22} />
                </button>
            </header>

            {/* Topbar desktop — visible solo en >= lg */}
            <div className="hidden lg:flex justify-between items-center h-14 bg-[#0a0a0a] px-4 sticky top-0 z-30 shrink-0">
                <h2 className="font-semibold text-white text-sm truncate">{titulo}</h2>
                <div className="flex flex-col items-end shrink-0 ml-3">
                    <span className="font-mono text-white text-sm font-semibold tabular-nums leading-tight">
                        {hora}
                    </span>
                    <span className="text-white/40 text-xs leading-tight capitalize">
                        {fecha}
                    </span>
                </div>
            </div>
        </>
    )
}
