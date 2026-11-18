'use client'

import { useState, useEffect, useTransition } from 'react'
import { TopBar } from '@/components/top-bar'
import { getPagosPendientes, marcarComoPagado } from './actions'
import { Sidebar } from '@/components/sidebar'
import { AlertCircle, CheckCircle2, Car, Bike, Wallet, RefreshCw, TrendingUp } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { fmtCol } from '@/lib/utils'

function formatFecha(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}
function formatPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
// Días transcurridos desde la salida — para ver de un vistazo qué tan
// atrasado está cada pago (útil acá, a diferencia de "tiempo prolongado"
// en Accesos: esto sí tiene un significado claro y accionable).
function diasDesde(iso: string) {
    return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
}
function chipAntiguedad(dias: number) {
    if (dias <= 0) return { label: 'Hoy', cls: 'bg-[#f4f1f9] text-[#8a80a6]' }
    if (dias === 1) return { label: 'Ayer', cls: 'bg-[#f4f1f9] text-[#8a80a6]' }
    if (dias <= 14) return { label: `Hace ${dias}d`, cls: 'bg-[#fff3df] text-[#a35400]' }
    return { label: `Hace ${dias}d`, cls: 'bg-rose-50 text-rose-600' }
}

type Pendiente = {
    id: string; placa: string; tipo_vehiculo: string; visita_a: string
    fecha_entrada: string; fecha_salida: string; valor_cobrado: number
    motivo_pendiente: string | null; numero_recibo: number; vigilante_nombre: string
}

// Chip de tipo de vehículo — mismos colores que Reportes y Vehículos
// (naranja = carro, fucsia = moto, violeta = bicicleta).
function ChipTipo({ tipo }: { tipo: string }) {
    const t = tipo?.toLowerCase()
    const color = t === 'carro'
        ? 'bg-[#fff3df] text-[#a35400]'
        : t === 'moto'
            ? 'bg-fuchsia-50 text-fuchsia-700'
            : 'bg-violet-50 text-violet-700'
    return (
        <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-bold capitalize whitespace-nowrap ${color}`}>
            {t === 'carro' ? <Car size={11} /> : <Bike size={11} />}
            {tipo}
        </span>
    )
}

export default function PagosPendientesPage() {
    const [pendientes, setPendientes] = useState<Pendiente[]>([])
    const [cargando, setCargando] = useState(true)
    const [confirmId, setConfirmId] = useState<string | null>(null)
    const [isPending, startTransition] = useTransition()
    const supabase = createClient()

    const cargar = () => {
        startTransition(async () => {
            try {
                const data = await getPagosPendientes()
                setPendientes(data as Pendiente[])
            } catch { }
            setCargando(false)
        })
    }

    useEffect(() => {
        cargar()
        // Tiempo real
        const ch = supabase.channel('pendientes_rt')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, cargar)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const handleMarcarPagado = async (id: string) => {
        try {
            await marcarComoPagado(id)
            setPendientes(p => p.filter(r => r.id !== id))
            setConfirmId(null)
        } catch (err: any) { alert(err.message) }
    }

    const totalPendiente = pendientes.reduce((s, r) => s + (r.valor_cobrado || 0), 0)
    const promedio = pendientes.length > 0 ? Math.round(totalPendiente / pendientes.length) : 0

    const mensajeLista = cargando
        ? 'Cargando…'
        : pendientes.length === 0
            ? 'Sin pagos pendientes'
            : `${pendientes.length} registro${pendientes.length !== 1 ? 's' : ''} pendiente${pendientes.length !== 1 ? 's' : ''}`

    return (
        <div className="min-h-dvh bg-[#f4f1f9]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-64">
                <TopBar titulo="Pagos pendientes" />
                <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 sm:space-y-5 fade-in">

                    {/* ── HEADER ─────────────────────────────────────────── */}
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0 shadow-[0_10px_20px_-10px_rgba(255,122,47,0.95)]">
                                <AlertCircle size={20} className="text-[#2a1600]" strokeWidth={2.4} />
                            </span>
                            <div className="min-w-0">
                                <h1 className="text-xl sm:text-2xl font-black text-[#1c1630] tracking-tight">Pagos pendientes</h1>
                                <p className="text-sm text-[#8a80a6] mt-0.5">Visitantes que salieron sin cancelar</p>
                            </div>
                        </div>
                        <button onClick={cargar} disabled={isPending} aria-label="Actualizar"
                            className="w-10 h-10 flex items-center justify-center rounded-xl border border-[#e8e3f2] bg-white text-[#5b4a8a] hover:bg-[#faf8fd] active:scale-[0.97] transition-all shadow-sm disabled:opacity-40 shrink-0">
                            <RefreshCw size={15} className={isPending ? 'animate-spin' : ''} />
                        </button>
                    </div>

                    {/* ── STATS ──────────────────────────────────────────── */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#e8e3f2] px-3 py-2.5 sm:py-3 min-w-0">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <div className="w-6 h-6 rounded-md bg-[#fff3df] flex items-center justify-center shrink-0">
                                    <AlertCircle size={11} className="text-[#c2600a]" />
                                </div>
                                <p className="text-[9px] sm:text-[10px] font-bold text-[#8a80a6] uppercase tracking-wide leading-none truncate">Pendientes</p>
                            </div>
                            <p className="text-xl sm:text-2xl font-black text-[#1c1630] leading-none tabular-nums">{pendientes.length}</p>
                        </div>
                        <div className="bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] rounded-xl sm:rounded-2xl border border-[#ffb020]/40 shadow-[0_14px_28px_-18px_rgba(255,122,47,0.9)] px-3 py-2.5 sm:py-3 min-w-0">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <div className="w-6 h-6 rounded-md bg-white/30 flex items-center justify-center shrink-0">
                                    <Wallet size={11} className="text-[#2a1600]" />
                                </div>
                                <p className="text-[9px] sm:text-[10px] font-bold text-[#2a1600]/70 uppercase tracking-wide leading-none truncate">Por cobrar</p>
                            </div>
                            <p className="text-lg sm:text-2xl font-black text-[#2a1600] leading-none truncate tabular-nums">{formatPesos(totalPendiente)}</p>
                        </div>
                        <div className="hidden sm:block bg-white rounded-2xl border border-[#e8e3f2] px-3 py-3 min-w-0">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <div className="w-6 h-6 rounded-md bg-[#f4f1f9] flex items-center justify-center shrink-0">
                                    <TrendingUp size={11} className="text-[#8a80a6]" />
                                </div>
                                <p className="text-[10px] font-bold text-[#8a80a6] uppercase tracking-wide leading-none truncate">Promedio</p>
                            </div>
                            <p className="text-2xl font-black text-[#1c1630] leading-none tabular-nums">{formatPesos(promedio)}</p>
                        </div>
                    </div>

                    {/* ── ESTADO VACÍO / CARGANDO ────────────────────────── */}
                    {pendientes.length === 0 && (
                        <div className="bg-white rounded-2xl border border-[#e8e3f2] shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] py-16 flex flex-col items-center text-center px-4">
                            <div className="w-16 h-16 rounded-2xl bg-[#faf8fd] border border-[#eee9f6] flex items-center justify-center mb-4">
                                <CheckCircle2 size={30} strokeWidth={1.4} className={cargando ? 'text-[#d3cbe6]' : 'text-emerald-400'} />
                            </div>
                            <p className="font-bold text-[#1c1630] mb-1">{mensajeLista}</p>
                            {!cargando && <p className="text-sm text-[#8a80a6]">¡Todo al día! No hay pagos pendientes.</p>}
                        </div>
                    )}

                    {/* ── TABLA (escritorio) ─────────────────────────────── */}
                    {pendientes.length > 0 && (
                        <div className="hidden sm:block bg-white rounded-2xl border border-[#e8e3f2] shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] overflow-hidden">
                            <div className="px-5 py-3.5 border-b border-[#efeaf7]">
                                <p className="text-sm font-bold text-[#1c1630]">{mensajeLista}</p>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm min-w-[640px]">
                                    <thead>
                                        <tr className="bg-[#faf8fd] border-b border-[#efeaf7]">
                                            {['Recibo', 'Placa', 'Tipo', 'Visita a', 'Salida', 'Valor', 'Motivo', 'Registrado por', 'Acción'].map(h => (
                                                <th key={h} className={`px-4 py-3 text-left text-xs font-bold text-[#8a80a6] uppercase tracking-wider whitespace-nowrap
                                                    ${h === 'Visita a' ? 'hidden md:table-cell' : ''}
                                                    ${h === 'Motivo' ? 'hidden lg:table-cell' : ''}
                                                    ${h === 'Registrado por' ? 'hidden xl:table-cell' : ''}
                                                    ${h === 'Acción' ? 'text-right' : ''}`}>{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#f0ecf8]">
                                        {pendientes.map(r => {
                                            const antiguedad = chipAntiguedad(diasDesde(r.fecha_salida))
                                            return (
                                                <tr key={r.id} className="hover:bg-[#faf8fd]/80 transition-colors">
                                                    <td className="px-4 py-3 font-mono text-xs text-[#8a80a6] font-bold whitespace-nowrap">#{r.numero_recibo}</td>
                                                    <td className="px-4 py-3 font-black text-[#1c1630] tracking-widest text-sm whitespace-nowrap">{r.placa.toUpperCase()}</td>
                                                    <td className="px-4 py-3"><ChipTipo tipo={r.tipo_vehiculo} /></td>
                                                    <td className="px-4 py-3 text-xs text-[#5b4a8a] max-w-[160px] truncate hidden md:table-cell">{r.visita_a || '—'}</td>
                                                    <td className="px-4 py-3 text-xs text-[#5b4a8a] whitespace-nowrap">
                                                        <div className="flex items-center gap-1.5">
                                                            {formatFecha(r.fecha_salida)}
                                                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${antiguedad.cls}`}>{antiguedad.label}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 font-black text-[#c2600a] text-sm whitespace-nowrap tabular-nums">
                                                        {(r.valor_cobrado || 0) > 0 ? formatPesos(r.valor_cobrado) : 'Sin cobro'}
                                                    </td>
                                                    <td className="px-4 py-3 text-xs text-[#5b4a8a] max-w-[180px] hidden lg:table-cell">
                                                        {r.motivo_pendiente
                                                            ? <span className="truncate block" title={r.motivo_pendiente}>{r.motivo_pendiente}</span>
                                                            : <span className="text-[#c3bbd9]">—</span>}
                                                    </td>
                                                    <td className="px-4 py-3 text-xs text-[#8a80a6] hidden xl:table-cell">{r.vigilante_nombre || <span className="text-[#c3bbd9]">—</span>}</td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex justify-end">
                                                            {confirmId === r.id ? (
                                                                <div className="flex items-center gap-1.5">
                                                                    <button onClick={() => handleMarcarPagado(r.id)}
                                                                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors">
                                                                        Confirmar
                                                                    </button>
                                                                    <button onClick={() => setConfirmId(null)}
                                                                        className="px-2.5 py-1.5 rounded-lg border border-[#e8e3f2] text-xs font-bold text-[#5b4a8a] hover:bg-[#faf8fd] transition-colors">
                                                                        No
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <button onClick={() => setConfirmId(r.id)}
                                                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100 transition-colors whitespace-nowrap">
                                                                    <CheckCircle2 size={12} /> Marcar pagado
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* ── TARJETAS (móvil) ───────────────────────────────── */}
                    {pendientes.length > 0 && (
                        <div className="sm:hidden space-y-3">
                            <p className="text-xs font-bold text-[#8a80a6] px-1">{mensajeLista}</p>
                            {pendientes.map(r => {
                                const antiguedad = chipAntiguedad(diasDesde(r.fecha_salida))
                                return (
                                    <div key={r.id} className="bg-white rounded-2xl border border-[#e8e3f2] p-4">
                                        <div className="flex items-start justify-between gap-2 mb-3">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="font-mono text-xs text-[#8a80a6] font-bold">#{r.numero_recibo}</span>
                                                    <span className="font-black text-[#1c1630] tracking-widest text-base truncate">{r.placa.toUpperCase()}</span>
                                                </div>
                                                <div className="mt-1.5"><ChipTipo tipo={r.tipo_vehiculo} /></div>
                                            </div>
                                            <span className="font-black text-[#c2600a] text-sm shrink-0 tabular-nums">
                                                {(r.valor_cobrado || 0) > 0 ? formatPesos(r.valor_cobrado) : 'Sin cobro'}
                                            </span>
                                        </div>

                                        {r.motivo_pendiente && (
                                            <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-[#fff3df] border border-[#ffe4b3] mb-3">
                                                <AlertCircle size={13} className="text-[#c2600a] mt-0.5 shrink-0" />
                                                <p className="text-xs text-[#a35400] break-words min-w-0">{r.motivo_pendiente}</p>
                                            </div>
                                        )}

                                        <div className="border-t border-[#eee9f6] pt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                                            <div className="col-span-2 min-w-0">
                                                <p className="text-[#8a80a6] font-bold mb-0.5">Visita a</p>
                                                <p className="text-[#1c1630] font-semibold truncate">{r.visita_a || '—'}</p>
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-[#8a80a6] font-bold mb-0.5">Salida</p>
                                                <p className="text-[#1c1630] font-semibold flex items-center gap-1.5 flex-wrap">
                                                    {formatFecha(r.fecha_salida)}
                                                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${antiguedad.cls}`}>{antiguedad.label}</span>
                                                </p>
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-[#8a80a6] font-bold mb-0.5">Registrado por</p>
                                                <p className="text-[#1c1630] font-semibold truncate">{r.vigilante_nombre || '—'}</p>
                                            </div>
                                        </div>

                                        <div className="mt-3 pt-3 border-t border-[#eee9f6]">
                                            {confirmId === r.id ? (
                                                <div className="flex gap-2">
                                                    <button onClick={() => setConfirmId(null)}
                                                        className="flex-1 py-2.5 rounded-xl border border-[#e8e3f2] text-sm font-bold text-[#5b4a8a] active:bg-[#faf8fd]">
                                                        Cancelar
                                                    </button>
                                                    <button onClick={() => handleMarcarPagado(r.id)}
                                                        className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold active:bg-emerald-700">
                                                        Confirmar pago
                                                    </button>
                                                </div>
                                            ) : (
                                                <button onClick={() => setConfirmId(r.id)}
                                                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-bold active:bg-emerald-100">
                                                    <CheckCircle2 size={15} /> Marcar pagado
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}

                </main>
            </div>
        </div>
    )
}
