'use client'

import { useEffect, useState } from 'react'

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function TopBar({ titulo }: { titulo: string }) {
    const [ahora, setAhora] = useState<Date | null>(null)

    useEffect(() => {
        setAhora(new Date())
        const t = setInterval(() => setAhora(new Date()), 1000)
        return () => clearInterval(t)
    }, [])

    const hora = ahora
        ? ahora.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
        : '--:--:-- --'

    const fecha = ahora
        ? `${DIAS[ahora.getDay()]}, ${ahora.getDate()} ${MESES[ahora.getMonth()]}. ${ahora.getFullYear()}`
        : ''

    return (
        <div className="hidden lg:flex justify-between items-center h-14 bg-[#0a0a0a] px-4 sticky top-0 z-30 shrink-0">
            <h2 className="font-semibold text-white text-sm sm:text-base truncate">{titulo}</h2>
            <div className="flex flex-col items-end shrink-0 ml-3">
                <span className="font-mono text-white text-sm sm:text-base font-semibold tabular-nums leading-tight">
                    {hora}
                </span>
                <span className="text-white/40 text-[10px] sm:text-xs leading-tight capitalize hidden sm:block">
                    {fecha}
                </span>
            </div>
        </div>
    )
}