'use client'

import { useState, useTransition, useEffect } from 'react'
import { TopBar } from '@/components/top-bar'
import { getReporteData, getVigilantes, eliminarRegistro, type FiltrosReporte } from './actions'
import { hoyCol, fmtCol } from '@/lib/utils'
import { Sidebar } from '@/components/sidebar'
import {
    TrendingUp, Search, Download, Clock,
    CheckCircle2, Car, Bike, X, Trash2, AlertTriangle,
    CalendarDays, Filter, ChevronDown, AlertCircle
} from 'lucide-react'

// ── Tipos ─────────────────────────────────────────────────────
type Registro = {
    id: string
    placa: string | null
    tipo_vehiculo: string
    visita_a: string
    fecha_entrada: string
    fecha_salida: string | null
    estado_registro: string
    valor_cobrado: number
    numero_recibo: number
    estado_pago: string
    perfiles: { nombre: string } | null
    vigilante_entrada_nombre?: string | null
    vigilante_salida_nombre?: string | null
}

const REPORTE_MAX_REGISTROS = 1000

function hoy() { return hoyCol() }

function formatPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function formatFecha(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}
function duracion(entrada: string, salida: string | null) {
    const mins = Math.floor(((salida ? new Date(salida) : new Date()).getTime() - new Date(entrada).getTime()) / 60000)
    if (mins < 60) return `${mins}m`
    return `${Math.floor(mins / 60)}h${mins % 60 > 0 ? ` ${mins % 60}m` : ''}`
}

// ── Atajos de fecha ────────────────────────────────────────────
function getAtajoFechas() {
    const hoyStr = hoy()
    const ayer = new Date(new Date().setDate(new Date().getDate() - 1))
        .toISOString().slice(0, 10)
    const semanaInicio = (() => {
        const d = new Date(); d.setDate(d.getDate() - d.getDay() + 1)
        return d.toISOString().slice(0, 10)
    })()
    const mesInicio = hoyStr.slice(0, 8) + '01'
    return [
        { label: 'Hoy', desde: hoyStr, hasta: hoyStr },
        { label: 'Ayer', desde: ayer, hasta: ayer },
        { label: 'Esta semana', desde: semanaInicio, hasta: hoyStr },
        { label: 'Este mes', desde: mesInicio, hasta: hoyStr },
    ]
}

const inputCls = `w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-neutral-700
  focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400
  bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100 transition-all`

// ── Modal confirmar eliminar ───────────────────────────────────
function ModalEliminar({ registro, onConfirm, onClose, cargando }: {
    registro: Registro; onConfirm: () => void; onClose: () => void; cargando: boolean
}) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-white dark:bg-neutral-900 rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden">
                <div className="bg-red-50 dark:bg-red-500/10 border-b border-red-100 dark:border-red-800/40 px-5 py-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-500/15 flex items-center justify-center shrink-0">
                        <Trash2 size={18} className="text-red-600" />
                    </div>
                    <div>
                        <p className="font-bold text-red-800 text-sm">Eliminar registro</p>
                        <p className="text-xs text-red-400 mt-0.5">Esta acción no se puede deshacer</p>
                    </div>
                    <button onClick={onClose} className="ml-auto p-1.5 text-red-300 hover:text-red-600 transition-colors">
                        <X size={16} />
                    </button>
                </div>
                <div className="px-5 py-4 space-y-3">
                    <div className="bg-gray-50 dark:bg-neutral-800/60 rounded-xl p-4 space-y-2.5">
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-gray-400 dark:text-gray-500">Recibo</span>
                            <span className="font-mono font-bold text-gray-800 dark:text-gray-200">#{registro.numero_recibo}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-gray-400 dark:text-gray-500">Placa</span>
                            <span className="font-black text-gray-900 dark:text-gray-100 tracking-widest text-sm">{registro.placa?.toUpperCase() || '—'}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-gray-400 dark:text-gray-500">Visita a</span>
                            <span className="text-xs text-gray-600 dark:text-gray-400 text-right max-w-[180px] truncate">{registro.visita_a || '—'}</span>
                        </div>
                        {(registro.valor_cobrado || 0) > 0 && (
                            <div className="border-t border-gray-200 dark:border-neutral-700 pt-2.5">
                                <div className="flex justify-between items-center">
                                    <span className="text-xs font-semibold text-red-600">Se descontará</span>
                                    <span className="font-black text-red-600">− {formatPesos(registro.valor_cobrado)}</span>
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="flex items-start gap-2 px-1">
                        <AlertTriangle size={12} className="text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-xs text-gray-400 dark:text-gray-500">Quedará en el historial de auditoría con tu nombre y la hora exacta.</p>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={onClose} disabled={cargando}
                            className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 transition-colors disabled:opacity-50">
                            Cancelar
                        </button>
                        <button onClick={onConfirm} disabled={cargando}
                            className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
                            {cargando
                                ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Eliminando…</>
                                : <><Trash2 size={14} /> Eliminar</>}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}

// ── Fila de la tabla ───────────────────────────────────────────
function FilaRegistro({ r, esAdmin, onEliminar }: {
    r: Registro; esAdmin: boolean; onEliminar: (r: Registro) => void
}) {
    const [expandida, setExpandida] = useState(false)
    const tipoColor = r.tipo_vehiculo === 'carro'
        ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-700'
        : r.tipo_vehiculo === 'moto'
            ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700'
            : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700'

    return (
        <>
            {/* Fila principal */}
            <tr className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                onClick={() => setExpandida(v => !v)}>
                <td className="px-4 py-3 font-mono text-xs text-gray-400 dark:text-gray-500 font-bold whitespace-nowrap">
                    #{r.numero_recibo}
                </td>
                <td className="px-4 py-3">
                    <span className="font-black text-gray-900 dark:text-gray-100 tracking-widest text-sm">{r.placa?.toUpperCase() || '—'}</span>
                </td>
                <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-bold capitalize ${tipoColor}`}>
                        {r.tipo_vehiculo === 'carro' ? <Car size={11} /> : <Bike size={11} />}
                        {r.tipo_vehiculo}
                    </span>
                </td>
                <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 max-w-[120px] truncate hidden md:table-cell">
                    {r.visita_a || '—'}
                </td>
                <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap hidden sm:table-cell">
                    {formatFecha(r.fecha_entrada)}
                </td>
                <td className="px-4 py-3 hidden lg:table-cell">
                    <span className="flex items-center gap-1 text-xs text-gray-400 dark:text-gray-500 whitespace-nowrap">
                        <Clock size={11} /> {duracion(r.fecha_entrada, r.fecha_salida)}
                    </span>
                </td>
                <td className="px-4 py-3">
                    {r.estado_pago === 'pagado'
                        ? <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700">
                            <CheckCircle2 size={10} /> Pagado
                        </span>
                        : <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-700">
                            <Clock size={10} /> Pendiente
                        </span>
                    }
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                    <span className={`text-sm font-black ${(r.valor_cobrado || 0) > 0 ? 'text-emerald-600' : 'text-gray-300 dark:text-gray-600'}`}>
                        {(r.valor_cobrado || 0) > 0 ? formatPesos(r.valor_cobrado) : 'Gratis'}
                    </span>
                </td>
                <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                        <ChevronDown size={14} className={`text-gray-300 dark:text-gray-600 transition-transform ${expandida ? 'rotate-180' : ''}`} />
                        {esAdmin && (
                            <button onClick={e => { e.stopPropagation(); onEliminar(r) }}
                                className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-gray-300 dark:text-gray-600 hover:text-red-500 hover:bg-red-50 dark:bg-red-500/10 transition-all">
                                <Trash2 size={13} />
                            </button>
                        )}
                    </div>
                </td>
            </tr>

            {/* Fila expandida — detalles */}
            {expandida && (
                <tr className="bg-slate-50 border-b border-slate-100">
                    <td colSpan={9} className="px-4 py-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                            <div>
                                <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Visita a</p>
                                <p className="text-gray-700 dark:text-gray-300 font-medium">{r.visita_a || '—'}</p>
                            </div>
                            <div>
                                <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Entrada</p>
                                <p className="text-gray-700 dark:text-gray-300 font-medium">{formatFecha(r.fecha_entrada)}</p>
                            </div>
                            <div>
                                <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Salida</p>
                                <p className="text-gray-700 dark:text-gray-300 font-medium">{r.fecha_salida ? formatFecha(r.fecha_salida) : '—'}</p>
                            </div>
                            <div>
                                <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Duración</p>
                                <p className="text-gray-700 dark:text-gray-300 font-medium">{duracion(r.fecha_entrada, r.fecha_salida)}</p>
                            </div>
                            <div>
                                <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Vig. entrada</p>
                                <p className="text-gray-700 dark:text-gray-300 font-medium">{r.vigilante_entrada_nombre || '—'}</p>
                            </div>
                            <div>
                                <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Vig. salida</p>
                                <p className="text-gray-700 dark:text-gray-300 font-medium">{r.vigilante_salida_nombre || '—'}</p>
                            </div>
                        </div>
                    </td>
                </tr>
            )}
        </>
    )
}

// ── Tarjeta de registro (vista móvil, sin tabla) ────────────────
function TarjetaRegistroMobile({ r, esAdmin, onEliminar }: {
    r: Registro; esAdmin: boolean; onEliminar: (r: Registro) => void
}) {
    const tipoColor = r.tipo_vehiculo === 'carro'
        ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-700'
        : r.tipo_vehiculo === 'moto'
            ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700'
            : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700'

    return (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 p-4">
            {/* Cabecera: placa + estado/monto */}
            <div className="flex items-start justify-between gap-2 mb-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs text-gray-400 dark:text-gray-500 font-bold">#{r.numero_recibo}</span>
                        <span className="font-black text-gray-900 dark:text-gray-100 tracking-widest text-base truncate">{r.placa?.toUpperCase() || '—'}</span>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-bold capitalize mt-1.5 ${tipoColor}`}>
                        {r.tipo_vehiculo === 'carro' ? <Car size={10} /> : <Bike size={10} />}
                        {r.tipo_vehiculo}
                    </span>
                </div>
                <div className="text-right shrink-0">
                    <span className={`text-sm font-black block ${(r.valor_cobrado || 0) > 0 ? 'text-emerald-600' : 'text-gray-300 dark:text-gray-600'}`}>
                        {(r.valor_cobrado || 0) > 0 ? formatPesos(r.valor_cobrado) : 'Gratis'}
                    </span>
                    {r.estado_pago === 'pagado'
                        ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 mt-1">
                            <CheckCircle2 size={9} /> Pagado
                        </span>
                        : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-700 mt-1">
                            <Clock size={9} /> Pendiente
                        </span>}
                </div>
            </div>

            {/* Detalle */}
            <div className="border-t border-gray-100 dark:border-neutral-800 pt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                <div className="col-span-2 min-w-0">
                    <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Visita a</p>
                    <p className="text-gray-700 dark:text-gray-300 font-medium truncate">{r.visita_a || '—'}</p>
                </div>
                <div className="min-w-0">
                    <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Entrada</p>
                    <p className="text-gray-700 dark:text-gray-300 font-medium">{formatFecha(r.fecha_entrada)}</p>
                </div>
                <div className="min-w-0">
                    <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Duración</p>
                    <p className="text-gray-700 dark:text-gray-300 font-medium">{duracion(r.fecha_entrada, r.fecha_salida)}</p>
                </div>
                <div className="min-w-0">
                    <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Vig. entrada</p>
                    <p className="text-gray-700 dark:text-gray-300 font-medium truncate">{r.vigilante_entrada_nombre || '—'}</p>
                </div>
                <div className="min-w-0">
                    <p className="text-gray-400 dark:text-gray-500 font-semibold mb-0.5">Vig. salida</p>
                    <p className="text-gray-700 dark:text-gray-300 font-medium truncate">{r.vigilante_salida_nombre || '—'}</p>
                </div>
            </div>

            {esAdmin && (
                <button onClick={() => onEliminar(r)}
                    className="w-full flex items-center justify-center gap-1.5 mt-3 py-2 rounded-xl border border-gray-100 dark:border-neutral-800 text-xs font-semibold text-gray-400 dark:text-gray-500 hover:text-red-500 hover:bg-red-50 dark:bg-red-500/10 hover:border-red-100 dark:border-red-800/40 transition-colors">
                    <Trash2 size={12} /> Eliminar registro
                </button>
            )}
        </div>
    )
}

// ══════════════════════════════════════════════════════════════
export default function ReportesPage() {
    const [isPending, startTransition] = useTransition()
    const [registros, setRegistros] = useState<Registro[]>([])
    const [resumen, setResumen] = useState<any>(null)
    const [buscado, setBuscado] = useState(false)
    const [vigilantes, setVigilantes] = useState<any[]>([])
    const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
    const [esAdmin, setEsAdmin] = useState(false)
    const [truncado, setTruncado] = useState(false)
    const [total, setTotal] = useState(0)
    const [atajoActivo, setAtatjoActivo] = useState('Hoy')

    const [registroAEliminar, setRegistroAEliminar] = useState<Registro | null>(null)
    const [eliminando, setEliminando] = useState(false)
    const [errorEliminar, setErrorEliminar] = useState('')

    const [filtros, setFiltros] = useState<FiltrosReporte>({
        desde: hoy(), hasta: hoy(),
        tipo_vehiculo: 'todos', placa: '', estado_pago: 'todos', vigilante_id: 'todos',
    })

    const cargarDatos = (f: FiltrosReporte) => {
        startTransition(async () => {
            const r = await getReporteData(f)
            setRegistros(r.registros as Registro[])
            setResumen(r.resumen)
            setEsAdmin(r.esAdmin)
            setTruncado(r.truncado)
            setTotal(r.total)
            setBuscado(true)
        })
    }

    useEffect(() => {
        getVigilantes().then(setVigilantes)
        cargarDatos(filtros)
    }, [])

    const aplicarAtajo = (atajo: { label: string; desde: string; hasta: string }) => {
        const nf = { ...filtros, desde: atajo.desde, hasta: atajo.hasta }
        setFiltros(nf)
        setAtatjoActivo(atajo.label)
        cargarDatos(nf)
    }

    const handleBuscar = () => {
        setAtatjoActivo('')
        cargarDatos(filtros)
    }

    const handleConfirmarEliminar = async () => {
        if (!registroAEliminar) return
        setEliminando(true)
        setErrorEliminar('')
        const { ok, error } = await eliminarRegistro(registroAEliminar.id)
        if (!ok) { setErrorEliminar(error || 'Error al eliminar'); setEliminando(false); return }
        setRegistros(prev => prev.filter(r => r.id !== registroAEliminar.id))
        setResumen((prev: any) => {
            if (!prev) return prev
            const valor = registroAEliminar.valor_cobrado || 0
            const tipo = registroAEliminar.tipo_vehiculo?.toLowerCase()
            return {
                ...prev,
                totalRegistros: prev.totalRegistros - 1,
                totalIngresos: prev.totalIngresos - valor,
                carros: tipo === 'carro' ? prev.carros - 1 : prev.carros,
                motos: tipo === 'moto' ? prev.motos - 1 : prev.motos,
            }
        })
        setTotal(t => t - 1)
        setRegistroAEliminar(null)
        setEliminando(false)
    }

    const handleCSV = () => {
        if (!registros.length) return
        const headers = ['Recibo', 'Placa', 'Tipo', 'Visita a', 'Entrada', 'Salida', 'Duración', 'Estado pago', 'Cobrado', 'Vig. Entrada', 'Vig. Salida']
        const rows = registros.map(r => [
            `#${r.numero_recibo}`, r.placa?.toUpperCase() || '', r.tipo_vehiculo,
            r.visita_a || '', formatFecha(r.fecha_entrada),
            r.fecha_salida ? formatFecha(r.fecha_salida) : 'Adentro',
            duracion(r.fecha_entrada, r.fecha_salida), r.estado_pago || '',
            r.valor_cobrado || 0, r.vigilante_entrada_nombre || '', r.vigilante_salida_nombre || '',
        ])
        const csv = [headers, ...rows].map(row => row.join(',')).join('\n')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }))
        a.download = `reporte_${filtros.desde}_${filtros.hasta}.csv`
        a.click()
    }

    const atajos = getAtajoFechas()
    const hayFiltrosExtra = filtros.tipo_vehiculo !== 'todos' || filtros.estado_pago !== 'todos' || filtros.vigilante_id !== 'todos' || filtros.placa

    return (
        <div className="min-h-dvh bg-slate-50">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Reportes" />

                <main className="p-3 sm:p-5 lg:p-8 space-y-5 fade-in">

                    {/* ── HEADER ─────────────────────────────────────────── */}
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h1 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-gray-100 tracking-tight">Reportes</h1>
                            <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Consulta y exporta el historial de ingresos</p>
                        </div>
                        {registros.length > 0 && (
                            <button onClick={handleCSV}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:bg-neutral-800/60 active:scale-[0.97] transition-all shadow-sm shrink-0">
                                <Download size={15} className="text-emerald-500" />
                                <span className="hidden sm:inline">Exportar CSV</span>
                                <span className="sm:hidden">CSV</span>
                            </button>
                        )}
                    </div>

                    {/* ── PANEL DE BÚSQUEDA ──────────────────────────────── */}
                    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 shadow-sm overflow-hidden">

                        {/* Atajos de fecha */}
                        <div className="p-3 border-b border-gray-100 dark:border-neutral-800 flex flex-wrap items-center gap-2">
                            <CalendarDays size={14} className="text-gray-300 dark:text-gray-600 shrink-0" />
                            <div className="flex gap-2 flex-wrap">
                                {atajos.map(a => (
                                    <button key={a.label} onClick={() => aplicarAtajo(a)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${atajoActivo === a.label
                                            ? 'bg-gray-900 text-white'
                                            : 'bg-gray-50 dark:bg-neutral-800/60 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:bg-neutral-800'}`}>
                                        {a.label}
                                    </button>
                                ))}
                            </div>
                            <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
                                <input type="date" value={filtros.desde}
                                    onChange={e => setFiltros(f => ({ ...f, desde: e.target.value }))}
                                    className="flex-1 sm:flex-initial min-w-0 text-xs px-2 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400 focus:outline-none focus:border-blue-400 bg-white dark:bg-neutral-900" />
                                <span className="text-gray-300 dark:text-gray-600 text-xs shrink-0">—</span>
                                <input type="date" value={filtros.hasta}
                                    onChange={e => setFiltros(f => ({ ...f, hasta: e.target.value }))}
                                    className="flex-1 sm:flex-initial min-w-0 text-xs px-2 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400 focus:outline-none focus:border-blue-400 bg-white dark:bg-neutral-900" />
                            </div>
                        </div>

                        {/* Fila de acciones */}
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 border-b border-gray-100 dark:border-neutral-800">
                            {/* Búsqueda por placa */}
                            <div className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2 w-full sm:flex-1 sm:max-w-xs min-w-0">
                                <Car size={14} className="text-gray-300 dark:text-gray-600 shrink-0" />
                                <input value={filtros.placa || ''}
                                    onChange={e => setFiltros(f => ({ ...f, placa: e.target.value.toUpperCase() }))}
                                    onKeyDown={e => e.key === 'Enter' && handleBuscar()}
                                    placeholder="Placa…"
                                    className="flex-1 min-w-0 bg-transparent text-sm font-mono font-bold text-gray-800 dark:text-gray-200 placeholder:text-gray-300 dark:text-gray-600 placeholder:font-normal focus:outline-none uppercase" />
                                {filtros.placa && (
                                    <button onClick={() => setFiltros(f => ({ ...f, placa: '' }))}><X size={12} className="text-gray-400 dark:text-gray-500" /></button>
                                )}
                            </div>

                            <div className="flex items-center gap-2 sm:ml-auto">
                                {/* Botón filtros avanzados */}
                                <button onClick={() => setFiltrosAbiertos(v => !v)}
                                    className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-bold transition-all ${filtrosAbiertos || hayFiltrosExtra
                                        ? 'bg-gray-900 text-white border-gray-900'
                                        : 'border-gray-200 dark:border-neutral-700 text-gray-500 dark:text-gray-400 hover:border-gray-300 dark:border-neutral-600 bg-white dark:bg-neutral-900'}`}>
                                    <Filter size={13} />
                                    <span>Filtros</span>
                                    {hayFiltrosExtra && (
                                        <span className="w-4 h-4 rounded-full bg-blue-500 text-white text-[9px] font-black flex items-center justify-center shrink-0">
                                            {[filtros.tipo_vehiculo !== 'todos', filtros.estado_pago !== 'todos', filtros.vigilante_id !== 'todos', !!filtros.placa].filter(Boolean).length}
                                        </span>
                                    )}
                                </button>

                                <button onClick={handleBuscar} disabled={isPending}
                                    className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 active:scale-[0.97] transition-all disabled:opacity-50">
                                    <Search size={14} />
                                    {isPending ? 'Buscando…' : 'Buscar'}
                                </button>
                            </div>
                        </div>

                        {/* Panel filtros avanzados */}
                        {filtrosAbiertos && (
                            <div className="p-4 bg-slate-50 border-b border-gray-100 dark:border-neutral-800">
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-1.5">Tipo vehículo</label>
                                        <select value={filtros.tipo_vehiculo}
                                            onChange={e => setFiltros(f => ({ ...f, tipo_vehiculo: e.target.value }))}
                                            className={inputCls}>
                                            <option value="todos">Todos</option>
                                            <option value="carro">Carro</option>
                                            <option value="moto">Moto</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-1.5">Estado pago</label>
                                        <select value={filtros.estado_pago}
                                            onChange={e => setFiltros(f => ({ ...f, estado_pago: e.target.value }))}
                                            className={inputCls}>
                                            <option value="todos">Todos</option>
                                            <option value="pagado">Pagado</option>
                                            <option value="pendiente">Pendiente</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-1.5">Vigilante</label>
                                        <select value={filtros.vigilante_id}
                                            onChange={e => setFiltros(f => ({ ...f, vigilante_id: e.target.value }))}
                                            className={inputCls}>
                                            <option value="todos">Todos</option>
                                            {vigilantes.map(v => (
                                                <option key={v.id} value={v.id}>{v.nombre}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                {hayFiltrosExtra && (
                                    <button
                                        onClick={() => setFiltros(f => ({ ...f, tipo_vehiculo: 'todos', estado_pago: 'todos', vigilante_id: 'todos', placa: '' }))}
                                        className="mt-3 text-xs text-gray-400 dark:text-gray-500 hover:text-red-500 flex items-center gap-1 transition-colors">
                                        <X size={11} /> Limpiar filtros avanzados
                                    </button>
                                )}
                            </div>
                        )}

                        {/* Contador */}
                        <div className="px-4 py-2.5 flex items-center gap-3">
                            {isPending
                                ? <span className="text-xs text-gray-400 dark:text-gray-500 animate-pulse">Buscando…</span>
                                : buscado && (
                                    <span className="text-xs font-semibold text-gray-400 dark:text-gray-500">
                                        {registros.length === 0
                                            ? 'Sin resultados'
                                            : `${registros.length} registro${registros.length !== 1 ? 's' : ''}`}
                                        {truncado && <span className="text-amber-500 ml-1">(mostrando {REPORTE_MAX_REGISTROS.toLocaleString()} de {total.toLocaleString()})</span>}
                                    </span>
                                )
                            }
                        </div>
                    </div>

                    {/* ── STATS ──────────────────────────────────────────── */}
                    {resumen && (
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            {[
                                {
                                    label: 'Total ingresos', value: formatPesos(resumen.totalIngresos),
                                    bg: 'bg-emerald-50 dark:bg-emerald-500/10', border: 'border-emerald-100 dark:border-emerald-800/40', color: 'text-emerald-700',
                                    icon: <TrendingUp size={18} className="text-emerald-500" />, big: true,
                                },
                                {
                                    label: 'Registros', value: resumen.totalRegistros,
                                    bg: 'bg-white dark:bg-neutral-900', border: 'border-gray-200 dark:border-neutral-700', color: 'text-gray-800 dark:text-gray-200',
                                    icon: <CheckCircle2 size={18} className="text-blue-400" />, big: false,
                                },
                                {
                                    label: 'Carros', value: resumen.carros,
                                    bg: 'bg-blue-50 dark:bg-blue-500/10', border: 'border-blue-100 dark:border-blue-800/40', color: 'text-blue-700',
                                    icon: <Car size={18} className="text-blue-400" />, big: false,
                                },
                                {
                                    label: 'Motos', value: resumen.motos,
                                    bg: 'bg-amber-50 dark:bg-amber-500/10', border: 'border-amber-100 dark:border-amber-800/40', color: 'text-amber-700',
                                    icon: <Bike size={18} className="text-amber-400" />, big: false,
                                },
                            ].map(({ label, value, bg, border, color, icon, big }) => (
                                <div key={label} className={`${bg} rounded-2xl border ${border} p-4 flex flex-col gap-2`}>
                                    <div className="flex items-center justify-between">
                                        <p className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">{label}</p>
                                        {icon}
                                    </div>
                                    <p className={`font-black leading-tight break-words ${color} ${big ? 'text-2xl' : 'text-3xl'}`}>{value}</p>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Aviso truncado */}
                    {truncado && (
                        <div className="flex items-center gap-2.5 px-4 py-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-800/40 rounded-xl">
                            <AlertCircle size={15} className="text-amber-500 shrink-0" />
                            <p className="text-xs text-amber-700">
                                Hay más de {REPORTE_MAX_REGISTROS.toLocaleString()} registros. Reduce el rango de fechas para ver todos.
                            </p>
                        </div>
                    )}

                    {/* Error eliminar */}
                    {errorEliminar && (
                        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-800/40 rounded-xl">
                            <AlertTriangle size={14} className="text-red-400 shrink-0" />
                            <p className="text-xs text-red-600">{errorEliminar}</p>
                            <button onClick={() => setErrorEliminar('')} className="ml-auto text-red-300 hover:text-red-500"><X size={13} /></button>
                        </div>
                    )}

                    {/* ── LISTA MÓVIL (tarjetas, sin scroll horizontal) ───── */}
                    {buscado && registros.length > 0 && (
                        <div className="sm:hidden space-y-3">
                            {registros.map(r => (
                                <TarjetaRegistroMobile key={r.id} r={r} esAdmin={esAdmin} onEliminar={reg => { setErrorEliminar(''); setRegistroAEliminar(reg) }} />
                            ))}
                        </div>
                    )}

                    {/* ── TABLA (escritorio) ─────────────────────────────── */}
                    {buscado && registros.length > 0 && (
                        <div className="hidden sm:block bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 shadow-sm overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm min-w-[640px]">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-gray-100 dark:border-neutral-800">
                                            {['#', 'Placa', 'Tipo', 'Visita a', 'Entrada', 'Duración', 'Pago', 'Cobrado', ''].map((h, i) => (
                                                <th key={i} className={`px-4 py-3 text-left text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider whitespace-nowrap
                                                    ${h === 'Visita a' ? 'hidden md:table-cell' : ''}
                                                    ${h === 'Entrada' ? 'hidden sm:table-cell' : ''}
                                                    ${h === 'Duración' ? 'hidden lg:table-cell' : ''}
                                                `}>{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {registros.map(r => (
                                            <FilaRegistro key={r.id} r={r} esAdmin={esAdmin} onEliminar={reg => { setErrorEliminar(''); setRegistroAEliminar(reg) }} />
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Estado vacío */}
                    {buscado && registros.length === 0 && !isPending && (
                        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 py-16 flex flex-col items-center text-center px-4">
                            <div className="w-16 h-16 rounded-2xl bg-gray-50 dark:bg-neutral-800/60 flex items-center justify-center mb-4">
                                <Car size={32} strokeWidth={1.2} className="text-gray-300 dark:text-gray-600" />
                            </div>
                            <p className="font-bold text-gray-600 dark:text-gray-400 mb-1">Sin registros para este período</p>
                            <p className="text-sm text-gray-400 dark:text-gray-500">Prueba cambiando las fechas o los filtros</p>
                        </div>
                    )}

                </main>
            </div>

            {registroAEliminar && (
                <ModalEliminar
                    registro={registroAEliminar}
                    onConfirm={handleConfirmarEliminar}
                    onClose={() => { setRegistroAEliminar(null); setErrorEliminar('') }}
                    cargando={eliminando}
                />
            )}
        </div>
    )
}