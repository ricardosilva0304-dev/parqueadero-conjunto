'use client'

import { useState, useEffect, useTransition } from 'react'
import { TopBar } from '@/components/top-bar'
import { getPagosPendientes, marcarComoPagado } from './actions'
import { Sidebar } from '@/components/sidebar'
import { AlertCircle, CheckCircle2, Clock, Car, TrendingUp, RefreshCw } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

function formatFecha(iso: string) {
    return new Date(iso).toLocaleString('es-CO', {
        day: '2-digit', month: 'short', year: '2-digit',
        hour: '2-digit', minute: '2-digit'
    })
}
function formatPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

type Pendiente = {
    id: string; placa: string; tipo_vehiculo: string; visita_a: string
    fecha_entrada: string; fecha_salida: string; valor_cobrado: number
    motivo_pendiente: string | null; numero_recibo: number; vigilante_nombre: string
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
    }, [])

    const handleMarcarPagado = async (id: string) => {
        try {
            await marcarComoPagado(id)
            setPendientes(p => p.filter(r => r.id !== id))
            setConfirmId(null)
        } catch (err: any) { alert(err.message) }
    }

    const totalPendiente = pendientes.reduce((s, r) => s + (r.valor_cobrado || 0), 0)

    return (
        <div className="flex min-h-dvh bg-[#f5f5f5] overflow-x-hidden">
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden w-full lg:ml-60 lg:w-[calc(100%-240px)]">
                <TopBar titulo="Pagos pendientes" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-5 fade-in">

                    {/* Header */}
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900">Pagos pendientes</h1>
                            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">Visitantes que salieron sin cancelar</p>
                        </div>
                        <button onClick={cargar} disabled={isPending}
                            className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors disabled:opacity-40">
                            <RefreshCw size={16} className={isPending ? 'animate-spin' : ''} />
                        </button>
                    </div>

                    {/* Resumen */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                        <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
                            <div className="flex items-center justify-between mb-1.5">
                                <p className="text-xs text-gray-400 font-medium">Pendientes</p>
                                <AlertCircle size={15} className="text-amber-500" />
                            </div>
                            <p className="text-xl sm:text-2xl font-bold text-amber-600">{pendientes.length}</p>
                        </div>
                        <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
                            <div className="flex items-center justify-between mb-1.5">
                                <p className="text-xs text-gray-400 font-medium">Por cobrar</p>
                                <TrendingUp size={15} className="text-gray-500" />
                            </div>
                            <p className="text-lg sm:text-xl font-bold text-gray-900 truncate">{formatPesos(totalPendiente)}</p>
                        </div>
                        <div className="hidden sm:block bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
                            <div className="flex items-center justify-between mb-1.5">
                                <p className="text-xs text-gray-400 font-medium">Promedio</p>
                                <Car size={15} className="text-gray-400" />
                            </div>
                            <p className="text-xl sm:text-2xl font-bold text-gray-900">
                                {pendientes.length > 0 ? formatPesos(Math.round(totalPendiente / pendientes.length)) : '$0'}
                            </p>
                        </div>
                    </div>

                    {/* Lista */}
                    <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 overflow-hidden">
                        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100">
                            <p className="text-sm font-semibold text-gray-700">
                                {cargando ? 'Cargando…' : pendientes.length === 0 ? 'Sin pagos pendientes' : `${pendientes.length} registro${pendientes.length !== 1 ? 's' : ''} pendiente${pendientes.length !== 1 ? 's' : ''}`}
                            </p>
                        </div>

                        {pendientes.length === 0 && !cargando && (
                            <div className="flex flex-col items-center justify-center py-14 text-gray-300 px-4">
                                <CheckCircle2 size={40} strokeWidth={1} className="mb-3 text-emerald-300" />
                                <p className="text-sm text-gray-400 text-center">¡Todo al día! No hay pagos pendientes.</p>
                            </div>
                        )}

                        {pendientes.length > 0 && (
                            <>
                                {/* Tabla — desktop */}
                                <div className="hidden sm:block overflow-x-auto">
                                    <table className="w-full text-sm min-w-[700px]">
                                        <thead>
                                            <tr className="bg-gray-50 border-b border-gray-100">
                                                {['Recibo', 'Placa', 'Tipo', 'Visita a', 'Salida', 'Valor', 'Motivo', 'Registrado por', 'Acción'].map(h => (
                                                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {pendientes.map(r => (
                                                <tr key={r.id} className="hover:bg-amber-50/30 transition-colors">
                                                    <td className="px-4 py-3.5 font-mono font-bold text-gray-500 text-xs">#{r.numero_recibo}</td>
                                                    <td className="px-4 py-3.5 font-black text-gray-900 tracking-wider">{r.placa.toUpperCase()}</td>
                                                    <td className="px-4 py-3.5">
                                                        <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 text-gray-600 capitalize">{r.tipo_vehiculo}</span>
                                                    </td>
                                                    <td className="px-4 py-3.5 text-xs text-gray-500 max-w-[120px] truncate">{r.visita_a || '—'}</td>
                                                    <td className="px-4 py-3.5 text-xs text-gray-500 whitespace-nowrap">{formatFecha(r.fecha_salida)}</td>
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
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Cards — móvil */}
                                <div className="sm:hidden divide-y divide-gray-50">
                                    {pendientes.map(r => (
                                        <div key={r.id} className="px-4 py-4 space-y-3">
                                            {/* Fila 1: placa + valor */}
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <span className="font-black text-gray-900 tracking-wider text-base">{r.placa.toUpperCase()}</span>
                                                    <span className="ml-2 font-mono text-xs text-gray-400">#{r.numero_recibo}</span>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <span className="text-xs text-gray-400 capitalize">{r.tipo_vehiculo}</span>
                                                        <span className="text-gray-300 text-xs">·</span>
                                                        <span className="text-xs text-gray-400">{r.visita_a || '—'}</span>
                                                    </div>
                                                </div>
                                                <span className="font-bold text-amber-700 text-sm shrink-0">
                                                    {(r.valor_cobrado || 0) > 0 ? formatPesos(r.valor_cobrado) : 'Sin cobro'}
                                                </span>
                                            </div>

                                            {/* Fila 2: motivo */}
                                            {r.motivo_pendiente && (
                                                <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-100">
                                                    <AlertCircle size={13} className="text-amber-500 mt-0.5 shrink-0" />
                                                    <p className="text-xs text-amber-700">{r.motivo_pendiente}</p>
                                                </div>
                                            )}

                                            {/* Fila 3: fecha + vigilante + botón */}
                                            <div className="flex items-center justify-between gap-2">
                                                <div>
                                                    <p className="text-xs text-gray-400 flex items-center gap-1">
                                                        <Clock size={11} /> {formatFecha(r.fecha_salida)}
                                                    </p>
                                                    <p className="text-xs text-gray-400 mt-0.5">{r.vigilante_nombre}</p>
                                                </div>
                                                {confirmId === r.id ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <button onClick={() => handleMarcarPagado(r.id)}
                                                            className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                                                            ✓ Confirmar
                                                        </button>
                                                        <button onClick={() => setConfirmId(null)}
                                                            className="px-2.5 py-2 rounded-lg border border-gray-200 text-xs text-gray-500">
                                                            No
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button onClick={() => setConfirmId(r.id)}
                                                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50
                                       text-emerald-700 text-xs font-semibold">
                                                        <CheckCircle2 size={13} /> Pagado
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>

                </main>
            </div>
        </div>
    )
}