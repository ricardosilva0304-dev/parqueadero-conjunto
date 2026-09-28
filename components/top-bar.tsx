'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Menu, Clock3, Bell, Car } from 'lucide-react'
import { EVENTO_MENU, NAV_ICONOS } from '@/components/sidebar'

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// Colombia es UTC-5 fijo. Calculamos la hora manualmente para no depender
// de la zona horaria del navegador (que puede estar en cualquier ciudad).
const COL_OFFSET_MS = -5 * 60 * 60 * 1000

function getNowColombia(): Date {
    return new Date(Date.now() + COL_OFFSET_MS)
}

/** Cuadro de ícono con acento caléndula — mismo lenguaje visual del Sidebar. */
function IconoCaja({ children, onClick, label }: { children: React.ReactNode; onClick?: () => void; label?: string }) {
    const Tag = onClick ? 'button' : 'div'
    return (
        <Tag
            onClick={onClick}
            aria-label={label}
            className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#ffb020]/20 to-[#ff7a2f]/10
                border border-[#ffb020]/25 flex items-center justify-center shrink-0 text-[#ffb020]
                active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-[#ffb020]"
        >
            {children}
        </Tag>
    )
}

// El usuario (avatar, nombre, rol) y "Cerrar sesión" viven únicamente en el
// Sidebar — este TopBar ya no los repite, solo título/hora/notificaciones,
// para no mostrar dos veces la misma información en pantalla.
export function TopBar({ titulo }: { titulo: string }) {
    const [ahora, setAhora] = useState<Date | null>(null)
    const pathname = usePathname()
    const IconoSeccion = NAV_ICONOS[pathname] || Car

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
            return { hm: `${h}:${min}`, seg: sec, ampm }
        })()
        : null

    const fecha = ahora
        ? `${DIAS[ahora.getUTCDay()]}, ${ahora.getUTCDate()} ${MESES[ahora.getUTCMonth()]}. ${ahora.getUTCFullYear()}`
        : ''

    return (
        <>
            {/* ═══════════════ Topbar móvil — visible solo en < lg ═══════════════ */}
            <header className="lg:hidden sticky top-0 z-30 bg-[#120e1d] shrink-0 relative overflow-hidden border-b border-white/[0.06]">
                <div className="pointer-events-none absolute -right-8 -top-14 w-36 h-36 rounded-full bg-[#ffb020]/10 blur-3xl" />

                <div className="relative flex items-center justify-between gap-2 h-16 px-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <IconoCaja onClick={() => window.dispatchEvent(new Event(EVENTO_MENU))} label="Abrir menú">
                            <Menu size={19} />
                        </IconoCaja>
                        <div className="min-w-0">
                            <p className="text-[9px] font-bold text-[#b9b0d0]/70 uppercase tracking-widest leading-none mb-1">Panel de control</p>
                            <h2 className="font-black text-white text-base leading-none truncate">{titulo}</h2>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-2 h-10 pl-2.5 pr-3 rounded-2xl bg-white/5 border border-white/10 shrink-0">
                            <Clock3 size={14} className="text-[#ffb020] shrink-0" />
                            <p className="font-mono text-white text-[11px] font-bold tabular-nums leading-none">
                                {hora ? `${hora.hm} ${hora.ampm}` : '--:--'}
                            </p>
                        </div>
                        <button className="relative w-10 h-10 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white/60 active:bg-white/10 transition-colors shrink-0">
                            <Bell size={16} />
                            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#ffb020] ring-2 ring-[#120e1d]" />
                        </button>
                    </div>
                </div>
            </header>

            {/* ═══════════════ Topbar desktop — visible solo en >= lg ═══════════════ */}
            <div className="hidden lg:block sticky top-0 z-30 shrink-0 relative overflow-hidden bg-[#120e1d] border-b border-white/[0.06]">
                <div className="pointer-events-none absolute -right-16 -top-20 w-72 h-72 rounded-full bg-[#ffb020]/10 blur-3xl" />
                <div className="pointer-events-none absolute left-1/3 -bottom-24 w-64 h-64 rounded-full bg-fuchsia-500/10 blur-3xl" />

                <div className="relative flex items-center justify-between h-16 px-6">
                    {/* Ícono + título */}
                    <div className="flex items-center gap-3.5 min-w-0">
                        <IconoCaja>
                            <IconoSeccion size={20} />
                        </IconoCaja>
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold text-[#b9b0d0]/70 uppercase tracking-widest mb-0.5">Panel de control</p>
                            <h2 className="font-black text-white text-lg leading-none truncate">{titulo}</h2>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        {/* Reloj en tarjeta */}
                        <div className="flex items-center gap-2.5 pl-2.5 pr-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10">
                            <div className="w-8 h-8 rounded-lg bg-[#ffb020]/10 border border-[#ffb020]/20 flex items-center justify-center shrink-0">
                                <Clock3 size={15} className="text-[#ffb020]" />
                            </div>
                            <div className="leading-tight">
                                <p className="font-mono text-white text-sm font-bold tabular-nums">
                                    {hora ? `${hora.hm}:${hora.seg} ${hora.ampm}` : '--:--:-- --'}
                                </p>
                                <p className="text-white/40 text-[11px] capitalize">{fecha}</p>
                            </div>
                        </div>

                        {/* Notificaciones */}
                        <button className="relative w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors">
                            <Bell size={17} />
                            <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#ffb020] ring-2 ring-[#120e1d]" />
                        </button>
                    </div>
                </div>
            </div>
        </>
    )
}