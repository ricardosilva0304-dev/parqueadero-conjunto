'use client'

import { useEffect, useRef, useState } from 'react'
import { Car, Clock3, Bell } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// Colombia es UTC-5 fijo. Calculamos la hora manualmente para no depender
// de la zona horaria del navegador (que puede estar en cualquier ciudad).
const COL_OFFSET_MS = -5 * 60 * 60 * 1000

function getNowColombia(): Date {
    return new Date(Date.now() + COL_OFFSET_MS)
}

/** Punto verde con "ping" — mismo lenguaje visual del badge "Activo" que
 *  se usa en el detalle de Accesos, reutilizado aquí para el estado en vivo. */
function PuntoEnVivo() {
    return (
        <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
        </span>
    )
}

export function TopBar({ titulo }: { titulo: string }) {
    const [ahora, setAhora] = useState<Date | null>(null)
    const [perfil, setPerfil] = useState<{ nombre: string; rol: string } | null>(null)
    const cargado = useRef(false)
    const supabase = useRef(createClient()).current

    useEffect(() => {
        setAhora(getNowColombia())
        const t = setInterval(() => setAhora(getNowColombia()), 1000)
        return () => clearInterval(t)
    }, [])

    // Perfil del usuario — mismo dato que ya carga el Sidebar, para mostrar
    // sus iniciales/nombre/rol también arriba, sin pedirle nada al padre.
    useEffect(() => {
        if (cargado.current) return
        cargado.current = true
        supabase.auth.getSession().then(async ({ data: { session } }) => {
            if (!session?.user) return
            const { data } = await supabase
                .from('perfiles').select('nombre, rol').eq('id', session.user.id).single()
            if (data) setPerfil(data)
        })
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    // Usamos métodos UTC porque el Date ya fue desplazado al offset de Colombia
    const hora = ahora
        ? (() => {
            let h = ahora.getUTCHours()
            const min = String(ahora.getUTCMinutes()).padStart(2, '0')
            const sec = String(ahora.getUTCSeconds()).padStart(2, '0')
            const ampm = h >= 12 ? 'p. m.' : 'a. m.'
            h = h % 12 || 12
            return { hm: `${h}:${min}`, seg: sec, ampm }
        })()
        : null

    const fecha = ahora
        ? `${DIAS[ahora.getUTCDay()]}, ${ahora.getUTCDate()} ${MESES[ahora.getUTCMonth()]}. ${ahora.getUTCFullYear()}`
        : ''

    const inicial = perfil?.nombre?.charAt(0)?.toUpperCase() || '?'

    return (
        <>
            {/* ═══════════════ Topbar móvil — visible solo en < lg ═══════════════ */}
            <header className="lg:hidden sticky top-0 z-30 bg-[#0a0a0a] shrink-0 relative overflow-hidden">
                <div className="pointer-events-none absolute -right-8 -top-14 w-36 h-36 rounded-full bg-emerald-500/10 blur-3xl" />

                {/* Fila principal: logo, título, notificaciones, avatar */}
                <div className="relative flex items-center justify-between h-14 px-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-7 h-7 bg-white rounded-md flex items-center justify-center shrink-0">
                            <Car size={14} className="text-black" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-bold text-white text-xs leading-tight">{titulo}</p>
                            <p className="font-bold text-white/60 text-[10px] leading-tight truncate">El Parque de las Flores</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button className="relative w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-white/50 active:bg-white/10 transition-colors">
                            <Bell size={14} />
                            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        </button>
                        <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                            <span className="text-[11px] font-bold text-white">{inicial}</span>
                        </div>
                    </div>
                </div>

                {/* Fila secundaria: estado en vivo + reloj/fecha */}
                <div className="relative flex items-center justify-between gap-2 px-4 pb-2.5">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-400 uppercase tracking-wide">
                        <PuntoEnVivo /> En vivo
                    </span>
                    <span className="font-mono text-white/60 text-[11px] font-semibold tabular-nums truncate">
                        {hora ? `${hora.hm}:${hora.seg} ${hora.ampm}` : '--:--:-- --'}
                        <span className="text-white/30 font-sans font-normal"> · </span>
                        <span className="text-white/40 capitalize font-sans">{fecha}</span>
                    </span>
                </div>
            </header>

            {/* ═══════════════ Topbar desktop — visible solo en >= lg ═══════════════ */}
            <div className="hidden lg:block sticky top-0 z-30 shrink-0 relative overflow-hidden bg-[#0a0a0a]">
                <div className="pointer-events-none absolute -right-16 -top-20 w-72 h-72 rounded-full bg-emerald-500/10 blur-3xl" />
                <div className="pointer-events-none absolute left-1/3 -bottom-24 w-64 h-64 rounded-full bg-blue-500/5 blur-3xl" />

                <div className="relative flex items-center justify-between h-16 px-6">
                    {/* Título + eyebrow + estado en vivo */}
                    <div className="min-w-0">
                        <p className="text-[10px] font-bold text-white/35 uppercase tracking-widest mb-0.5">Panel de control</p>
                        <div className="flex items-center gap-2.5">
                            <h2 className="font-black text-white text-lg leading-none truncate">{titulo}</h2>
                            <span className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-400/20 text-[10px] font-bold text-emerald-400 uppercase tracking-wide shrink-0">
                                <PuntoEnVivo /> En vivo
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        {/* Reloj en tarjeta */}
                        <div className="flex items-center gap-2.5 pl-2.5 pr-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10">
                            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                                <Clock3 size={15} className="text-emerald-400" />
                            </div>
                            <div className="leading-tight">
                                <p className="font-mono text-white text-sm font-bold tabular-nums">
                                    {hora ? `${hora.hm}:${hora.seg} ${hora.ampm}` : '--:--:-- --'}
                                </p>
                                <p className="text-white/40 text-[11px] capitalize">{fecha}</p>
                            </div>
                        </div>

                        {/* Notificaciones */}
                        <button className="relative w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors">
                            <Bell size={16} />
                            <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        </button>

                        {/* Usuario */}
                        <div className="flex items-center gap-2.5 pl-1 pr-3 py-1 rounded-xl bg-white/5 border border-white/10">
                            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                                <span className="text-xs font-bold text-white">{inicial}</span>
                            </div>
                            <div className="leading-tight hidden xl:block">
                                <p className="text-xs font-bold text-white truncate max-w-[120px]">{perfil?.nombre || '—'}</p>
                                <p className="text-[10px] text-white/40 capitalize">{perfil?.rol || ''}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    )
}