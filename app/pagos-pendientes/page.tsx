'use client'

import { useState, useEffect, useTransition } from 'react'
import { TopBar } from '@/components/top-bar'
import { getPagosPendientes, marcarComoPagado } from './actions'
import { Sidebar } from '@/components/sidebar'
import { AlertCircle, CheckCircle2, Clock, Car, Bike, Wallet, RefreshCw, TrendingUp } from 'lucide-react'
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
    if (dias <= 0) return { label: 'Hoy', cls: 'bg-gray-100 text-gray-500' }
    if (dias === 1) return { label: 'Ayer', cls: 'bg-gray-100 text-gray-500' }
    if (dias <= 14) return { label: `Hace ${dias}d`, cls: 'bg-amber-50 text-amber-600' }
    return { label: `Hace ${dias}d`, cls: 'bg-rose-50 text-rose-600' }
}

type Pendiente = {
    id: string; placa: string; tipo_vehiculo: string; visita_a: string
    fecha_entrada: string; fecha_salida: string; valor_cobrado: number
    motivo_pendiente: string | null; numero_recibo: number; vigilante_nombre: string
}

// Chip de tipo de vehículo — mismos colores que el resto de la app
// (azul = carro, violeta = moto/otro).
function ChipTipo({ tipo }: { tipo: string }) {
    const esCarro = tipo?.toLowerCase() === 'carro'
    return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold capitalize
            ${esCarro ? 'bg-blue-50 text-blue-600' : 'bg-violet-50 text-violet-600'}`}>
            {esCarro ? <Car size={10} /> : <Bike size={10} />}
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

    return (
        <div className="min-h-dvh bg-[#f0f2f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-64">
                <TopBar titulo="Pagos pendientes" />
                <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 sm:space-y-5 fade-in">

                    {/* Header */}
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-gray-900">Pagos pendientes</h1>
                            <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Visitantes que salieron sin cancelar</p>
                        </div>
                        <button onClick={cargar} disabled={isPending}
                            className="p-2.5 rounded-xl border border-gray-200 text-gray-400 hover:text-gray-700 hover:bg-white transition-colors disabled:opacity-40 shrink-0">
                            <RefreshCw size={16} className={isPending ? 'animate-spin' : ''} />
                        </button>
                    </div>

                    {/* Resumen — mismo patrón de ícono-en-caja-de-color del resto de la app */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 px-3 py-2.5 sm:py-3">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <div className="w-6 h-6 rounded-md bg-amber-50 flex items-center justify-center shrink-0">
                                    <AlertCircle size={11} className="text-amber-500" />
                                </div>
                                <p className="text-[9px] sm:text-[10px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">Pendientes</p>
                            </div>
                            <p className="text-xl sm:text-2xl font-black text-gray-900 leading-none">{pendientes.length}</p>
                        </div>
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 px-3 py-2.5 sm:py-3">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <div className="w-6 h-6 rounded-md bg-emerald-50 flex items-center justify-center shrink-0">
                                    <Wallet size={11} className="text-emerald-500" />
                                </div>
                                <p className="text-[9px] sm:text-[10px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">Por cobrar</p>
                            </div>
                            <p className="text-base sm:text-2xl font-black text-gray-900 leading-none truncate">{formatPesos(totalPendiente)}</p>
                        </div>
                        <div className="hidden sm:block bg-white rounded-xl sm:rounded-2xl border border-gray-100 px-3 py-2.5 sm:py-3">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <div className="w-6 h-6 rounded-md bg-gray-100 flex items-center justify-center shrink-0">
                                    <TrendingUp size={11} className="text-gray-400" />
                                </div>
                                <p className="text-[9px] sm:text-[10px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">Promedio</p>
                            </div>
                            <p className="text-xl sm:text-2xl font-black text-gray-900 leading-none">{formatPesos(promedio)}</p>
                        </div>
                    </div>

                    {/* Lista */}
                    <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 overflow-hidden">
                        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100">
                            <p className="text-sm font-bold text-gray-700">
                                {cargando ? 'Cargando…' : pendientes.length === 0 ? 'Sin pagos pendientes' : `${pendientes.length} registro${pendientes.length !== 1 ? 's' : ''} pendiente${pendientes.length !== 1 ? 's' : ''}`}
                            </p>
                        </div>

                        {pendientes.length === 0 && !cargando && (
                            <div className="flex flex-col items-center justify-center py-14 text-gray-300 px-4">
                                <div className="w-14 h-14 rounded-2xl bg-emerald-50 flex items-center justify-center mb-3">
                                    <CheckCircle2 size={26} strokeWidth={1.5} className="text-emerald-400" />
                                </div>
                                <p className="text-sm text-gray-400 text-center">¡Todo al día! No hay pagos pendientes.</p>
                            </div>
                        )}

                        {pendientes.length > 0 && (
                            <>
                                {/* Tabla — desktop */}
                                <div className="hidden sm:block overflow-x-auto">
                                    <table className="w-full text-sm min-w-[760px]">
                                        <thead>
                                            <tr className="bg-gray-50 border-b border-gray-100">
                                                {['Recibo', 'Placa', 'Tipo', 'Visita a', 'Salida', 'Valor', 'Motivo', 'Registrado por', 'Acción'].map(h => (
                                                    <th key={h} className="px-4 py-3 text-left text-xs font-bold text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {pendientes.map(r => {
                                                const antiguedad = chipAntiguedad(diasDesde(r.fecha_salida))
                                                return (
                                                    <tr key={r.id} className="hover:bg-amber-50/30 transition-colors">
                                                        <td className="px-4 py-3.5 font-mono font-bold text-gray-500 text-xs">#{r.numero_recibo}</td>
                                                        <td className="px-4 py-3.5 font-black text-gray-900 tracking-wider">{r.placa.toUpperCase()}</td>
                                                        <td className="px-4 py-3.5"><ChipTipo tipo={r.tipo_vehiculo} /></td>
                                                        <td className="px-4 py-3.5 text-xs text-gray-500 max-w-[120px] truncate">{r.visita_a || '—'}</td>
                                                        <td className="px-4 py-3.5 text-xs text-gray-500 whitespace-nowrap">
                                                            <div className="flex items-center gap-1.5">
                                                                {formatFecha(r.fecha_salida)}
                                                                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${antiguedad.cls}`}>{antiguedad.label}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3.5 font-bold text-amber-700 whitespace-nowrap">
                                                            {(r.valor_cobrado || 0) > 0 ? formatPesos(r.valor_cobrado) : 'Sin cobro'}
                                                        </td>
                                                        <td className="px-4 py-3.5 text-xs text-gray-500 max-w-[160px]">
                                                            {r.motivo_pendiente
                                                                ? <span className="truncate block">{r.motivo_pendiente}</span>
                                                                : <span className="text-gray-300">—</span>}
                                                        </td>
                                                        <td className="px-4 py-3.5 text-xs text-gray-400">{r.vigilante_nombre}</td>
                                                        <td className="px-4 py-3.5">
                                                            {confirmId === r.id ? (
                                                                <div className="flex items-center gap-1.5">
                                                                    <button onClick={() => handleMarcarPagado(r.id)}
                                                                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors">
                                                                        Confirmar
                                                                    </button>
                                                                    <button onClick={() => setConfirmId(null)}
                                                                        className="px-2 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-500 hover:bg-gray-50 transition-colors">
                                                                        No
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <button onClick={() => setConfirmId(r.id)}
                                                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50
                                               text-emerald-700 text-xs font-semibold hover:bg-emerald-100 transition-colors whitespace-nowrap">
                                                                    <CheckCircle2 size={12} /> Marcar pagado
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Tarjetas — móvil */}
                                <div className="sm:hidden p-3 space-y-2.5">
                                    {pendientes.map(r => {
                                        const antiguedad = chipAntiguedad(diasDesde(r.fecha_salida))
                                        return (
                                            <div key={r.id} className="rounded-2xl border border-gray-100 p-3.5 space-y-3">
                                                {/* Fila 1: placa + valor */}
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <span className="font-black text-gray-900 tracking-wider text-base">{r.placa.toUpperCase()}</span>
                                                            <span className="font-mono text-xs text-gray-300">#{r.numero_recibo}</span>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                                            <ChipTipo tipo={r.tipo_vehiculo} />
                                                            <span className="text-xs text-gray-400 truncate">{r.visita_a || '—'}</span>
                                                        </div>
                                                    </div>
                                                    <span className="font-black text-amber-700 text-sm shrink-0">
                                                        {(r.valor_cobrado || 0) > 0 ? formatPesos(r.valor_cobrado) : 'Sin cobro'}
                                                    </span>
                                                </div>

                                                {/* Fila 2: motivo */}
                                                {r.motivo_pendiente && (
                                                    <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-100">
                                                        <AlertCircle size={13} className="text-amber-500 mt-0.5 shrink-0" />
                                                        <p className="text-xs text-amber-700">{r.motivo_pendiente}</p>
                                                    </div>
                                                )}

                                                {/* Fila 3: fecha + vigilante + botón */}
                                                <div className="flex items-center justify-between gap-2 pt-1">
                                                    <div className="min-w-0">
                                                        <p className="text-xs text-gray-400 flex items-center gap-1.5 flex-wrap">
                                                            <Clock size={11} className="shrink-0" /> {formatFecha(r.fecha_salida)}
                                                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${antiguedad.cls}`}>{antiguedad.label}</span>
                                                        </p>
                                                        <p className="text-xs text-gray-400 mt-1 truncate">{r.vigilante_nombre}</p>
                                                    </div>
                                                    {confirmId === r.id ? (
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <button onClick={() => handleMarcarPagado(r.id)}
                                                                className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                                                                Confirmar
                                                            </button>
                                                            <button onClick={() => setConfirmId(null)}
                                                                className="px-2.5 py-2 rounded-lg border border-gray-200 text-xs text-gray-500">
                                                                No
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <button onClick={() => setConfirmId(r.id)}
                                                            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50
                                           text-emerald-700 text-xs font-semibold shrink-0">
                                                            <CheckCircle2 size={13} /> Pagado
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </>
                        )}
                    </div>

                </main>
            </div>
        </div>
    )
}