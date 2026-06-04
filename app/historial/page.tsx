'use client'

import { useState, useEffect, useTransition, useRef, useCallback } from 'react'
import { TopBar } from '@/components/top-bar'
import { useReactToPrint } from 'react-to-print'
import { getHistorial, getVigilantesHistorial, type FiltrosHistorial } from './actions'
import { hoyCol, primerDiaMesCol, fmtCol, fmtFechaTextoCol } from '@/lib/utils'
import { Sidebar } from '@/components/sidebar'
import { ReciboPrint } from '@/components/recibo-print'
import {
    History, Search, Printer, Clock, CheckCircle2,
    AlertCircle, SlidersHorizontal, X, Download, ChevronDown, ChevronUp, Calendar
} from 'lucide-react'

// Colombia es UTC-5 fijo. Todos los helpers de fecha usan
// timeZone: 'America/Bogota' para ser correctos sin importar
// la zona del navegador del usuario.
const COL_OFFSET_MS = -5 * 60 * 60 * 1000

// ── Helpers ───────────────────────────────────────────────────
function hoy() { return hoyCol() }
function primerDiaMes() { return primerDiaMesCol() }
function fmt(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}
function fmtPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function duracion(entrada: string, salida: string) {
    const mins = Math.floor((new Date(salida).getTime() - new Date(entrada).getTime()) / 60000)
    if (mins < 60) return `${mins}m`
    return `${Math.floor(mins / 60)}h ${mins % 60 > 0 ? `${mins % 60}m` : ''}`.trim()
}
function fmtDiaGrupo(fechaISO: string): string {
    // Comparamos en hora Colombia para que "Hoy" sea correcto en Colombia
    const hoyCol = new Date(Date.now() + COL_OFFSET_MS).toISOString().split('T')[0]
    const ayerD = new Date(Date.now() + COL_OFFSET_MS - 86400000)
    const ayerCol = ayerD.toISOString().split('T')[0]
    if (fechaISO === hoyCol) return 'Hoy'
    if (fechaISO === ayerCol) return 'Ayer'
    return fmtFechaTextoCol(fechaISO, { weekday: 'long', day: 'numeric', month: 'long' })
}
function fechaLocal(iso: string) {
    // Convierte un ISO UTC a YYYY-MM-DD en hora Colombia
    const d = new Date(new Date(iso).getTime() + COL_OFFSET_MS)
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

const inputCls = `w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors`

// ✅ FIX: Tipo actualizado con vigilante_entrada_nombre y vigilante_salida_nombre
// Antes solo existía vigilante_nombre (genérico) y siempre mostraba '—'
// porque los registros nuevos usan los campos separados de entrada/salida.
type Registro = {
    id: string
    placa: string
    tipo_vehiculo: string
    visita_a: string
    fecha_entrada: string
    fecha_salida: string
    numero_recibo: number
    valor_cobrado: number
    estado_pago: string
    motivo_pendiente: string | null
    // Campo legacy — puede venir de registros viejos
    vigilante_nombre: string
    // ✅ Campos nuevos separados por rol
    vigilante_entrada_nombre: string | null
    vigilante_salida_nombre: string | null
}

// Helper: devuelve el texto a mostrar para vigilante de entrada o salida.
// Si existe el campo específico lo usa; si no cae al campo legacy.
function nomVigEntrada(r: Registro) {
    return r.vigilante_entrada_nombre || r.vigilante_nombre || '—'
}
function nomVigSalida(r: Registro) {
    return r.vigilante_salida_nombre || '—'
}

// ── Componente impresión por recibo ───────────────────────────
function ReciboWrapper({ registro }: { registro: Registro }) {
    const ref = useRef<HTMLDivElement>(null)
    const handlePrint = useReactToPrint({
        contentRef: ref,
        documentTitle: `Recibo_${registro.placa}_${registro.numero_recibo}`,
    })
    if ((registro.valor_cobrado || 0) === 0) return null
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
                    <ReciboPrint
                        data={registro}
                        total={registro.valor_cobrado || 0}
                        vigilanteEntrada={nomVigEntrada(registro)}
                        vigilanteSalida={nomVigSalida(registro)}
                    />
                </div>
            </div>
        </>
    )
}

// ── Grupo de un día ───────────────────────────────────────────
function GrupoDia({ fecha, registros, defaultOpen }: {
    fecha: string
    registros: Registro[]
    defaultOpen: boolean
}) {
    const [open, setOpen] = useState(defaultOpen)
    const [expandido, setExpandido] = useState<string | null>(null)

    const totalDia = registros.reduce((s, r) => s + (r.valor_cobrado || 0), 0)
    const pendientes = registros.filter(r => r.estado_pago === 'pendiente').length

    return (
        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 overflow-hidden">
            {/* Cabecera clickeable */}
            <button
                onClick={() => setOpen(v => !v)}
                className="w-full flex items-center gap-3 px-4 sm:px-5 py-3.5 hover:bg-gray-50/60 transition-colors text-left"
            >
                <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center shrink-0">
                    <Calendar size={14} className="text-gray-500" />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 text-sm capitalize">{fmtDiaGrupo(fecha)}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-gray-400">{registros.length} registro{registros.length !== 1 ? 's' : ''}</span>
                        {pendientes > 0 && (
                            <>
                                <span className="text-gray-200">·</span>
                                <span className="text-xs text-amber-500 font-medium">{pendientes} pendiente{pendientes !== 1 ? 's' : ''}</span>
                            </>
                        )}
                    </div>
                </div>
                <div className="text-right shrink-0 mr-1">
                    <p className="text-sm font-bold text-emerald-600">{fmtPesos(totalDia)}</p>
                </div>
                <div className="text-gray-400 shrink-0">
                    {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </div>
            </button>

            {open && (
                <>
                    {/* ── Tabla desktop ─────────────────────────────────── */}
                    <div className="hidden md:block border-t border-gray-100">
                        <table className="w-full text-sm">
                            <colgroup>
                                <col style={{ width: '6%' }} />
                                <col style={{ width: '11%' }} />
                                <col style={{ width: '16%' }} />
                                <col style={{ width: '14%' }} />
                                <col style={{ width: '14%' }} />
                                {/* ✅ FIX: dos columnas de vigilante en desktop */}
                                <col style={{ width: '11%' }} />
                                <col style={{ width: '11%' }} />
                                <col style={{ width: '11%' }} />
                                <col style={{ width: '6%' }} />
                            </colgroup>
                            <thead>
                                <tr className="bg-gray-50 border-b border-gray-100">
                                    {['Recibo', 'Placa', 'Visita a', 'Entrada', 'Salida', 'Vig. entrada', 'Vig. salida', 'Cobrado', ''].map(h => (
                                        <th key={h} className="px-3 py-2.5 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap">
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {registros.map(r => (
                                    <tr key={r.id} className="hover:bg-gray-50/60 transition-colors">
                                        <td className="px-3 py-3 font-mono font-bold text-gray-400 text-xs">#{r.numero_recibo}</td>
                                        <td className="px-3 py-3">
                                            <p className="font-black text-gray-900 tracking-wider text-sm leading-none">{r.placa?.toUpperCase() || '—'}</p>
                                            <p className="text-xs text-gray-400 capitalize mt-0.5">{r.tipo_vehiculo}</p>
                                        </td>
                                        <td className="px-3 py-3 text-xs text-gray-500 truncate max-w-0">{r.visita_a || '—'}</td>
                                        <td className="px-3 py-3 text-xs text-gray-500 whitespace-nowrap">{fmt(r.fecha_entrada)}</td>
                                        <td className="px-3 py-3">
                                            <p className="text-xs text-gray-500 whitespace-nowrap">{fmt(r.fecha_salida)}</p>
                                            <span className="inline-flex items-center gap-1 text-xs text-gray-400 mt-0.5">
                                                <Clock size={10} className="text-gray-300" />
                                                {duracion(r.fecha_entrada, r.fecha_salida)}
                                            </span>
                                        </td>
                                        {/* ✅ FIX: vigilante de entrada */}
                                        <td className="px-3 py-3 text-xs text-gray-500 truncate max-w-0">
                                            {nomVigEntrada(r)}
                                        </td>
                                        {/* ✅ FIX: vigilante de salida */}
                                        <td className="px-3 py-3 text-xs text-gray-500 truncate max-w-0">
                                            {nomVigSalida(r)}
                                        </td>
                                        <td className="px-3 py-3">
                                            <p className={`text-xs font-bold whitespace-nowrap ${(r.valor_cobrado || 0) > 0 ? 'text-emerald-600' : 'text-gray-300'}`}>
                                                {(r.valor_cobrado || 0) > 0 ? fmtPesos(r.valor_cobrado) : 'Gratis'}
                                            </p>
                                            <span className={`inline-flex items-center gap-1 text-xs font-medium mt-0.5
                                                ${r.estado_pago === 'pendiente' ? 'text-amber-600' : 'text-emerald-600'}`}>
                                                {r.estado_pago === 'pendiente'
                                                    ? <><AlertCircle size={10} /> Pendiente</>
                                                    : <><CheckCircle2 size={10} /> Pagado</>}
                                            </span>
                                        </td>
                                        <td className="px-3 py-3 text-center"><ReciboWrapper registro={r} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* ── Cards móvil ───────────────────────────────────── */}
                    <div className="md:hidden divide-y divide-gray-50 border-t border-gray-100">
                        {registros.map(r => (
                            <div key={r.id}>
                                <button
                                    onClick={() => setExpandido(expandido === r.id ? null : r.id)}
                                    className="w-full text-left px-4 py-3.5 flex items-center gap-3 active:bg-gray-50 transition-colors"
                                >
                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0
                                        ${r.estado_pago === 'pendiente' ? 'bg-amber-50' : 'bg-emerald-50'}`}>
                                        {r.estado_pago === 'pendiente'
                                            ? <AlertCircle size={15} className="text-amber-500" />
                                            : <CheckCircle2 size={15} className="text-emerald-500" />}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="font-black text-gray-900 tracking-wider text-sm">{r.placa?.toUpperCase() || '—'}</span>
                                            <span className="font-mono text-xs text-gray-400">#{r.numero_recibo}</span>
                                        </div>
                                        <div className="flex items-center gap-2 mt-0.5 text-xs text-gray-400">
                                            <span className="capitalize">{r.tipo_vehiculo}</span>
                                            <span className="text-gray-300">·</span>
                                            <span>{fmt(r.fecha_salida)}</span>
                                        </div>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className={`text-sm font-bold ${(r.valor_cobrado || 0) > 0 ? 'text-emerald-600' : 'text-gray-300'}`}>
                                            {(r.valor_cobrado || 0) > 0 ? fmtPesos(r.valor_cobrado) : 'Gratis'}
                                        </p>
                                        {expandido === r.id
                                            ? <ChevronUp size={13} className="text-gray-400 ml-auto mt-0.5" />
                                            : <ChevronDown size={13} className="text-gray-400 ml-auto mt-0.5" />}
                                    </div>
                                </button>

                                {expandido === r.id && (
                                    <div className="px-4 pb-4 space-y-3 bg-gray-50/50 border-t border-gray-50">
                                        <div className="grid grid-cols-2 gap-2 pt-3">
                                            {/* ✅ FIX: vigilante separado en entrada y salida en móvil */}
                                            {[
                                                { label: 'Visita a', value: r.visita_a || '—' },
                                                { label: 'Duración', value: duracion(r.fecha_entrada, r.fecha_salida) },
                                                { label: 'Entrada', value: fmt(r.fecha_entrada) },
                                                { label: 'Salida', value: fmt(r.fecha_salida) },
                                                { label: 'Vig. entrada', value: nomVigEntrada(r) },
                                                { label: 'Vig. salida', value: nomVigSalida(r) },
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
        </div>
    )
}

// ══════════════════════════════════════════════════════════════
export default function HistorialPage() {
    const [registros, setRegistros] = useState<Registro[]>([])
    const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
    const [isPending, startTransition] = useTransition()
    const [buscado, setBuscado] = useState(false)
    const [filtrosOpen, setFiltrosOpen] = useState(true)

    const [filtros, setFiltros] = useState<FiltrosHistorial>({
        desde: primerDiaMes(),
        hasta: hoy(),
        placa: '',
        tipo_vehiculo: 'todos',
        estado_pago: 'todos',
        vigilante_id: 'todos',
    })

    useEffect(() => {
        getVigilantesHistorial().then(d => setVigilantes(d))
        buscar()
    }, [])

    const buscar = useCallback(() => {
        startTransition(async () => {
            const data = await getHistorial(filtros)
            setRegistros(data.registros as Registro[])
            setBuscado(true)
        })
    }, [filtros])

    const exportCSV = () => {
        if (!registros.length) return
        const headers = ['Recibo', 'Placa', 'Tipo', 'Visita a', 'Entrada', 'Salida', 'Duración', 'Cobrado', 'Estado pago', 'Motivo', 'Vig. Entrada', 'Vig. Salida']
        const rows = registros.map(r => [
            `#${r.numero_recibo}`, r.placa, r.tipo_vehiculo, r.visita_a || '',
            fmt(r.fecha_entrada), fmt(r.fecha_salida),
            duracion(r.fecha_entrada, r.fecha_salida),
            r.valor_cobrado || 0, r.estado_pago || 'pagado',
            r.motivo_pendiente || '',
            nomVigEntrada(r),
            nomVigSalida(r),
        ])
        const csv = [headers, ...rows].map(r => r.join(',')).join('\n')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }))
        a.download = `historial_${filtros.desde}_${filtros.hasta}.csv`
        a.click()
    }

    const mapaFechas: Record<string, Registro[]> = {}
    for (const r of registros) {
        const key = fechaLocal(r.fecha_salida || r.fecha_entrada)
        if (!mapaFechas[key]) mapaFechas[key] = []
        mapaFechas[key].push(r)
    }
    const grupos = Object.keys(mapaFechas)
        .sort((a, b) => b.localeCompare(a))
        .map(fecha => ({ fecha, registros: mapaFechas[fecha] }))

    const hoyKey = hoy()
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

            <div className="min-h-dvh bg-[#f5f5f5]">
                <Sidebar />
                <div className="flex flex-col min-h-dvh lg:ml-60">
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
                                    Registros finalizados agrupados por día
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

                        {/* Grupos */}
                        {buscado && (
                            <div className="space-y-2.5">
                                {isPending && grupos.length === 0 && (
                                    <div className="bg-white rounded-xl border border-gray-100 flex items-center justify-center py-10">
                                        <span className="text-sm text-gray-400 animate-pulse">Cargando...</span>
                                    </div>
                                )}
                                {!isPending && grupos.length === 0 && (
                                    <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 flex flex-col items-center justify-center py-14 px-4">
                                        <History size={40} strokeWidth={1} className="mb-3 text-gray-300" />
                                        <p className="text-sm text-gray-400 text-center">
                                            Sin registros para los filtros seleccionados
                                        </p>
                                    </div>
                                )}
                                {grupos.map(({ fecha, registros: regs }) => (
                                    <GrupoDia
                                        key={fecha}
                                        fecha={fecha}
                                        registros={regs}
                                        defaultOpen={fecha === hoyKey}
                                    />
                                ))}
                            </div>
                        )}

                    </main>
                </div>
            </div>
        </>
    )
}