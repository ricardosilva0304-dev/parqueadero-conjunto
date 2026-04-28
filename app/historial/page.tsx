'use client'

import { useState, useEffect, useTransition, useRef, useCallback } from 'react'
import { TopBar } from '@/components/top-bar'
import { useReactToPrint } from 'react-to-print'
import { getHistorial, getVigilantesHistorial, type FiltrosHistorial } from './actions'
import { Sidebar } from '@/components/sidebar'
import { ReciboPrint } from '@/components/recibo-print'
import {
    History, Search, Printer, Clock, CheckCircle2,
    AlertCircle, SlidersHorizontal, X, Download, ChevronDown, ChevronUp
} from 'lucide-react'

// ── Helpers ──────────────────────────────────────────────────
function hoy() { return new Date().toISOString().split('T')[0] }
function primerDiaMes() { const d = new Date(); d.setDate(1); return d.toISOString().split('T')[0] }
function fmt(iso: string) {
    return new Date(iso).toLocaleString('es-CO', {
        day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit'
    })
}
function fmtPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function duracion(entrada: string, salida: string) {
    const mins = Math.floor((new Date(salida).getTime() - new Date(entrada).getTime()) / 60000)
    if (mins < 60) return `${mins}m`
    return `${Math.floor(mins / 60)}h ${mins % 60 > 0 ? `${mins % 60}m` : ''}`.trim()
}

const inputCls = `w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors`

type Registro = {
    id: string; placa: string; tipo_vehiculo: string; visita_a: string
    fecha_entrada: string; fecha_salida: string; numero_recibo: number
    valor_cobrado: number; estado_pago: string; motivo_pendiente: string | null
    vigilante_nombre: string
}

// ── Componente impresión por recibo ───────────────────────────
function ReciboWrapper({ registro }: { registro: Registro }) {
    const ref = useRef<HTMLDivElement>(null)
    const handlePrint = useReactToPrint({
        contentRef: ref,
        documentTitle: `Recibo_${registro.placa}_${registro.numero_recibo}`,
    })
    return (
        <>
            <button
                onClick={() => handlePrint()}
                className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                title="Reimprimir recibo"
            >
                <Printer size={15} />
            </button>
            <div className="hidden">
                <div ref={ref}>
                    <ReciboPrint data={registro} total={registro.valor_cobrado || 0} />
                </div>
            </div>
        </>
    )
}

// ══════════════════════════════════════════════════════════════
export default function HistorialPage() {
    const [registros, setRegistros] = useState<Registro[]>([])
    const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
    const [isPending, startTransition] = useTransition()
    const [buscado, setBuscado] = useState(false)
    const [filtrosOpen, setFiltrosOpen] = useState(true)
    const [expandido, setExpandido] = useState<string | null>(null)

    const [filtros, setFiltros] = useState<FiltrosHistorial>({
        desde: primerDiaMes(),
        hasta: hoy(),
        placa: '',
        tipo_vehiculo: 'todos',
        estado_pago: 'todos',
        vigilante_id: 'todos',
    })

    // Cargar vigilantes y hacer búsqueda inicial
    useEffect(() => {
        getVigilantesHistorial().then(d => setVigilantes(d))
        buscar()
    }, [])

    const buscar = useCallback(() => {
        startTransition(async () => {
            const data = await getHistorial(filtros)
            setRegistros(data as Registro[])
            setBuscado(true)
        })
    }, [filtros])

    const exportCSV = () => {
        if (!registros.length) return
        const headers = ['Recibo', 'Placa', 'Tipo', 'Visita a', 'Entrada', 'Salida', 'Duración', 'Cobrado', 'Estado pago', 'Motivo', 'Vigilante']
        const rows = registros.map(r => [
            `#${r.numero_recibo}`, r.placa, r.tipo_vehiculo, r.visita_a || '',
            fmt(r.fecha_entrada), fmt(r.fecha_salida),
            duracion(r.fecha_entrada, r.fecha_salida),
            r.valor_cobrado || 0, r.estado_pago || 'pagado',
            r.motivo_pendiente || '', r.vigilante_nombre
        ])
        const csv = [headers, ...rows].map(r => r.join(',')).join('\n')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }))
        a.download = `historial_${filtros.desde}_${filtros.hasta}.csv`
        a.click()
    }

    // Resumen
    const totalCobrado = registros.reduce((s, r) => s + (r.valor_cobrado || 0), 0)
    const countPendiente = registros.filter(r => r.estado_pago === 'pendiente').length
    const countPagado = registros.filter(r => r.estado_pago !== 'pendiente').length

    return (
        <>
            <style>{`
        @media screen { .print-only { display: none !important; } }
        @media print {
          body * { visibility: hidden; }
          .print-only, .print-only * { visibility: visible; }
          .print-only { position: absolute; left: 0; top: 0; width: 100%; }
        }
      `}</style>

            <div className="app-layout">
                <Sidebar />
                <div className="main-content">
                    <TopBar titulo="Historial" />
                    <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-5 fade-in">

                        {/* Header */}
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900 flex items-center gap-2">
                                    <History size={22} className="text-gray-500" />
                                    Historial de recibos
                                </h1>
                                <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                                    Todos los registros finalizados · reimprimibles
                                </p>
                            </div>
                            <div className="flex gap-2">
                                <button onClick={() => setFiltrosOpen(v => !v)}
                                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                                    <SlidersHorizontal size={14} />
                                    <span className="hidden sm:inline">Filtros</span>
                                    {filtrosOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                </button>
                                {registros.length > 0 && (
                                    <button onClick={exportCSV}
                                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                                        <Download size={14} />
                                        <span className="hidden sm:inline">CSV</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Filtros */}
                        {filtrosOpen && (
                            <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-4 sm:p-5 space-y-3">
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Desde</label>
                                        <input type="date" value={filtros.desde}
                                            onChange={e => setFiltros(f => ({ ...f, desde: e.target.value }))}
                                            className={inputCls} />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Hasta</label>
                                        <input type="date" value={filtros.hasta}
                                            onChange={e => setFiltros(f => ({ ...f, hasta: e.target.value }))}
                                            className={inputCls} />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Placa</label>
                                        <input placeholder="ABC123" value={filtros.placa}
                                            onChange={e => setFiltros(f => ({ ...f, placa: e.target.value.toUpperCase() }))}
                                            onKeyDown={e => e.key === 'Enter' && buscar()}
                                            className={`${inputCls} uppercase`} />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Vehículo</label>
                                        <select value={filtros.tipo_vehiculo}
                                            onChange={e => setFiltros(f => ({ ...f, tipo_vehiculo: e.target.value }))}
                                            className={inputCls}>
                                            <option value="todos">Todos</option>
                                            <option value="carro">Carro</option>
                                            <option value="moto">Moto</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Pago</label>
                                        <select value={filtros.estado_pago}
                                            onChange={e => setFiltros(f => ({ ...f, estado_pago: e.target.value }))}
                                            className={inputCls}>
                                            <option value="todos">Todos</option>
                                            <option value="pagado">Pagado</option>
                                            <option value="pendiente">Pendiente</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Vigilante</label>
                                        <select value={filtros.vigilante_id}
                                            onChange={e => setFiltros(f => ({ ...f, vigilante_id: e.target.value }))}
                                            className={inputCls}>
                                            <option value="todos">Todos</option>
                                            {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                                        </select>
                                    </div>
                                </div>
                                <div className="flex gap-2 pt-1">
                                    <button onClick={buscar} disabled={isPending}
                                        className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-900 text-white text-sm font-medium
                               hover:bg-gray-800 active:scale-[0.98] transition-all disabled:opacity-50">
                                        <Search size={14} />
                                        {isPending ? 'Buscando...' : 'Buscar'}
                                    </button>
                                    <button onClick={() => {
                                        setFiltros({ desde: primerDiaMes(), hasta: hoy(), placa: '', tipo_vehiculo: 'todos', estado_pago: 'todos', vigilante_id: 'todos' })
                                    }} className="px-3 py-2.5 rounded-lg border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors flex items-center gap-1.5">
                                        <X size={13} /> Limpiar
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Resumen */}
                        {buscado && registros.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                                {[
                                    { label: 'Registros', value: registros.length, color: 'text-gray-700' },
                                    { label: 'Total cobrado', value: fmtPesos(totalCobrado), color: 'text-emerald-700' },
                                    { label: 'Pagados', value: countPagado, color: 'text-emerald-600' },
                                    { label: 'Pendientes', value: countPendiente, color: 'text-amber-600' },
                                ].map(({ label, value, color }) => (
                                    <div key={label} className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
                                        <p className="text-xs text-gray-400 mb-1.5">{label}</p>
                                        <p className={`text-lg sm:text-xl font-bold truncate ${color}`}>{value}</p>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Tabla / Lista */}
                        {buscado && (
                            <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 overflow-hidden">
                                <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
                                    <p className="text-sm font-semibold text-gray-700">
                                        {registros.length === 0
                                            ? 'Sin resultados'
                                            : `${registros.length} registro${registros.length !== 1 ? 's' : ''}`}
                                    </p>
                                    {isPending && <span className="text-xs text-gray-400 animate-pulse">Actualizando…</span>}
                                </div>

                                {registros.length > 0 && (
                                    <>
                                        {/* ── Tabla desktop ── */}
                                        <div className="hidden md:block overflow-x-auto">
                                            <table className="w-full text-sm min-w-[760px]">
                                                <thead>
                                                    <tr className="bg-gray-50 border-b border-gray-100">
                                                        {['Recibo', 'Placa', 'Tipo', 'Visita a', 'Entrada', 'Salida', 'Duración', 'Cobrado', 'Pago', 'Vigilante', ''].map(h => (
                                                            <th key={h} className="px-3 lg:px-4 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-50">
                                                    {registros.map(r => (
                                                        <tr key={r.id} className="hover:bg-gray-50/60 transition-colors group">
                                                            <td className="px-3 lg:px-4 py-3 font-mono font-bold text-gray-500 text-xs">
                                                                #{r.numero_recibo}
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3 font-black text-gray-900 tracking-wider">
                                                                {r.placa.toUpperCase()}
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3">
                                                                <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 text-gray-600 capitalize">
                                                                    {r.tipo_vehiculo}
                                                                </span>
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3 text-xs text-gray-500 max-w-[120px] truncate">
                                                                {r.visita_a || '—'}
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                                                                {fmt(r.fecha_entrada)}
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                                                                {fmt(r.fecha_salida)}
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                                                                <span className="flex items-center gap-1">
                                                                    <Clock size={10} className="text-gray-300" />
                                                                    {duracion(r.fecha_entrada, r.fecha_salida)}
                                                                </span>
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3 text-right whitespace-nowrap">
                                                                <span className={`text-xs font-bold ${(r.valor_cobrado || 0) > 0 ? 'text-emerald-600' : 'text-gray-300'}`}>
                                                                    {(r.valor_cobrado || 0) > 0 ? fmtPesos(r.valor_cobrado) : 'Gratis'}
                                                                </span>
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3">
                                                                {(r.estado_pago === 'pendiente') ? (
                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                                                                        <AlertCircle size={10} /> Pendiente
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 whitespace-nowrap">
                                                                        <CheckCircle2 size={10} /> Pagado
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3 text-xs text-gray-400 whitespace-nowrap">
                                                                {r.vigilante_nombre}
                                                            </td>
                                                            <td className="px-3 lg:px-4 py-3">
                                                                <ReciboWrapper registro={r} />
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* ── Cards móvil ── */}
                                        <div className="md:hidden divide-y divide-gray-50">
                                            {registros.map(r => (
                                                <div key={r.id}>
                                                    {/* Fila principal — siempre visible */}
                                                    <button
                                                        onClick={() => setExpandido(expandido === r.id ? null : r.id)}
                                                        className="w-full text-left px-4 py-3.5 flex items-center gap-3 active:bg-gray-50 transition-colors"
                                                    >
                                                        {/* Icono estado pago */}
                                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0
                              ${r.estado_pago === 'pendiente' ? 'bg-amber-50' : 'bg-emerald-50'}`}>
                                                            {r.estado_pago === 'pendiente'
                                                                ? <AlertCircle size={15} className="text-amber-500" />
                                                                : <CheckCircle2 size={15} className="text-emerald-500" />}
                                                        </div>

                                                        {/* Info principal */}
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-black text-gray-900 tracking-wider text-sm">{r.placa.toUpperCase()}</span>
                                                                <span className="font-mono text-xs text-gray-400">#{r.numero_recibo}</span>
                                                            </div>
                                                            <div className="flex items-center gap-2 mt-0.5 text-xs text-gray-400">
                                                                <span className="capitalize">{r.tipo_vehiculo}</span>
                                                                <span className="text-gray-300">·</span>
                                                                <span>{fmt(r.fecha_salida)}</span>
                                                            </div>
                                                        </div>

                                                        {/* Valor + expand */}
                                                        <div className="text-right shrink-0">
                                                            <p className={`text-sm font-bold ${(r.valor_cobrado || 0) > 0 ? 'text-emerald-600' : 'text-gray-300'}`}>
                                                                {(r.valor_cobrado || 0) > 0 ? fmtPesos(r.valor_cobrado) : 'Gratis'}
                                                            </p>
                                                            {expandido === r.id
                                                                ? <ChevronUp size={13} className="text-gray-400 ml-auto mt-0.5" />
                                                                : <ChevronDown size={13} className="text-gray-400 ml-auto mt-0.5" />}
                                                        </div>
                                                    </button>

                                                    {/* Detalle expandido */}
                                                    {expandido === r.id && (
                                                        <div className="px-4 pb-4 space-y-3 bg-gray-50/50 border-t border-gray-50">
                                                            <div className="grid grid-cols-2 gap-2 pt-3">
                                                                {[
                                                                    { label: 'Visita a', value: r.visita_a || '—' },
                                                                    { label: 'Duración', value: duracion(r.fecha_entrada, r.fecha_salida) },
                                                                    { label: 'Entrada', value: fmt(r.fecha_entrada) },
                                                                    { label: 'Salida', value: fmt(r.fecha_salida) },
                                                                    { label: 'Vigilante', value: r.vigilante_nombre },
                                                                    { label: 'Estado pago', value: r.estado_pago === 'pendiente' ? 'Pendiente' : 'Pagado' },
                                                                ].map(({ label, value }) => (
                                                                    <div key={label} className="bg-white rounded-xl border border-gray-100 p-3">
                                                                        <p className="text-xs text-gray-400 mb-0.5">{label}</p>
                                                                        <p className="text-xs font-semibold text-gray-800 truncate">{value}</p>
                                                                    </div>
                                                                ))}
                                                            </div>

                                                            {r.motivo_pendiente && (
                                                                <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-100">
                                                                    <AlertCircle size={13} className="text-amber-500 mt-0.5 shrink-0" />
                                                                    <p className="text-xs text-amber-700">{r.motivo_pendiente}</p>
                                                                </div>
                                                            )}

                                                            <ReciboWrapper registro={r} />
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}

                                {registros.length === 0 && !isPending && (
                                    <div className="flex flex-col items-center justify-center py-14 text-gray-300 px-4">
                                        <History size={40} strokeWidth={1} className="mb-3" />
                                        <p className="text-sm text-gray-400 text-center">
                                            Sin registros para los filtros seleccionados
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}

                    </main>
                </div>
            </div>
        </>
    )
}