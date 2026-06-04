'use client'

import { useState, useTransition, useEffect } from 'react'
import { TopBar } from '@/components/top-bar'
import { getReporteData, getVigilantes, eliminarRegistro, type FiltrosReporte } from './actions'
import { hoyCol } from '@/lib/utils'
import { Sidebar } from '@/components/sidebar'
import {
    BarChart3, TrendingUp, Search, Download, Clock,
    CheckCircle2, Car, SlidersHorizontal, X, Trash2, AlertTriangle
} from 'lucide-react'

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

function hoy() { return hoyCol() }

function formatPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function formatFecha(iso: string) {
    return new Date(iso).toLocaleString('es-CO', {
        day: '2-digit', month: '2-digit', year: '2-digit',
        hour: '2-digit', minute: '2-digit'
    })
}
function duracion(entrada: string, salida: string | null) {
    const mins = Math.floor(((salida ? new Date(salida) : new Date()).getTime() - new Date(entrada).getTime()) / 60000)
    if (mins < 60) return `${mins}m`
    return `${Math.floor(mins / 60)}h${mins % 60 > 0 ? ` ${mins % 60}m` : ''}`
}

const inputClass = `w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors`

// ── Modal de confirmación de eliminación ──────────────────────
function ModalEliminar({
    registro,
    onConfirm,
    onClose,
    cargando,
}: {
    registro: Registro
    onConfirm: () => void
    onClose: () => void
    cargando: boolean
}) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden">

                {/* Header rojo */}
                <div className="bg-red-50 border-b border-red-100 px-5 py-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                        <Trash2 size={18} className="text-red-600" />
                    </div>
                    <div>
                        <p className="font-semibold text-red-800 text-sm">Eliminar registro</p>
                        <p className="text-xs text-red-500 mt-0.5">Esta acción no se puede deshacer</p>
                    </div>
                    <button onClick={onClose} className="ml-auto p-1.5 text-red-300 hover:text-red-600 transition-colors">
                        <X size={16} />
                    </button>
                </div>

                {/* Datos del registro a eliminar */}
                <div className="px-5 py-4 space-y-3">
                    <div className="bg-gray-50 rounded-xl p-4 space-y-2.5">
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-gray-400 font-medium">Recibo</span>
                            <span className="font-mono font-bold text-gray-800 text-sm">#{registro.numero_recibo}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-gray-400 font-medium">Placa</span>
                            <span className="font-black text-gray-900 tracking-wider text-sm">{registro.placa?.toUpperCase() || '—'}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-gray-400 font-medium">Visita a</span>
                            <span className="text-xs text-gray-600 text-right max-w-[180px] truncate">{registro.visita_a || '—'}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-gray-400 font-medium">Entrada</span>
                            <span className="text-xs text-gray-600">{formatFecha(registro.fecha_entrada)}</span>
                        </div>
                        {registro.fecha_salida && (
                            <div className="flex justify-between items-center">
                                <span className="text-xs text-gray-400 font-medium">Salida</span>
                                <span className="text-xs text-gray-600">{formatFecha(registro.fecha_salida)}</span>
                            </div>
                        )}

                        {/* Impacto económico destacado */}
                        {(registro.valor_cobrado || 0) > 0 && (
                            <div className="border-t border-gray-200 pt-2.5 mt-1">
                                <div className="flex justify-between items-center">
                                    <span className="text-xs font-semibold text-red-600">Se descontará del total</span>
                                    <span className="font-black text-red-600 text-base">
                                        − {formatPesos(registro.valor_cobrado)}
                                    </span>
                                </div>
                                <p className="text-[10px] text-gray-400 mt-1">
                                    El resumen del día y del mes se actualizará automáticamente.
                                </p>
                            </div>
                        )}
                        {(registro.valor_cobrado || 0) === 0 && (
                            <div className="border-t border-gray-200 pt-2.5 mt-1">
                                <p className="text-xs text-gray-400">Este registro fue gratuito — no afecta los ingresos.</p>
                            </div>
                        )}
                    </div>

                    <div className="flex items-start gap-2 px-1">
                        <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-xs text-gray-500">
                            El registro quedará guardado en el <span className="font-semibold text-gray-700">historial de auditoría</span> con
                            tu nombre, fecha y hora de la eliminación.
                        </p>
                    </div>

                    <div className="flex gap-2 pt-1">
                        <button
                            onClick={onClose}
                            disabled={cargando}
                            className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
                        >
                            Cancelar
                        </button>
                        <button
                            onClick={onConfirm}
                            disabled={cargando}
                            className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                        >
                            {cargando
                                ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Eliminando...</>
                                : <><Trash2 size={14} /> Sí, eliminar</>
                            }
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}

// ── Página principal ──────────────────────────────────────────
export default function ReportesPage() {
    const [isPending, startTransition] = useTransition()
    const [registros, setRegistros] = useState<Registro[]>([])
    const [resumen, setResumen] = useState<any>(null)
    const [buscado, setBuscado] = useState(false)
    const [vigilantes, setVigilantes] = useState<any[]>([])
    const [filtrosVisibles, setFiltrosVisibles] = useState(false)
    const [esAdmin, setEsAdmin] = useState(false)
    const [truncado, setTruncado] = useState(false)
    const [total, setTotal] = useState(0)

    // Estado para eliminar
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
        cargarDatos({ desde: hoy(), hasta: hoy(), tipo_vehiculo: 'todos', placa: '', estado_pago: 'todos', vigilante_id: 'todos' })
    }, [])

    const handleBuscar = () => cargarDatos(filtros)

    const handleConfirmarEliminar = async () => {
        if (!registroAEliminar) return
        setEliminando(true)
        setErrorEliminar('')
        const { ok, error } = await eliminarRegistro(registroAEliminar.id)
        if (!ok) {
            setErrorEliminar(error || 'Error al eliminar')
            setEliminando(false)
            return
        }
        // Actualizar lista localmente sin recargar todo
        setRegistros(prev => prev.filter(r => r.id !== registroAEliminar.id))
        // Recalcular resumen descontando el valor del registro eliminado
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
            `#${r.numero_recibo}`,
            r.placa?.toUpperCase() || '',
            r.tipo_vehiculo,
            r.visita_a || '',
            formatFecha(r.fecha_entrada),
            r.fecha_salida ? formatFecha(r.fecha_salida) : 'Adentro',
            duracion(r.fecha_entrada, r.fecha_salida),
            r.estado_pago || '',
            r.valor_cobrado || 0,
            r.vigilante_entrada_nombre || '',
            r.vigilante_salida_nombre || '',
        ])
        const csv = [headers, ...rows].map(row => row.join(',')).join('\n')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }))
        a.download = `reporte_${filtros.desde}_${filtros.hasta}.csv`
        a.click()
    }

    return (
        <div className="min-h-dvh bg-[#f5f5f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Reportes" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 sm:space-y-5 fade-in">

                    {/* Header */}
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900">Reportes</h1>
                            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">Historial con filtros y exportación</p>
                        </div>
                        <button
                            onClick={() => setFiltrosVisibles(v => !v)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors sm:hidden"
                        >
                            <SlidersHorizontal size={14} /> Filtros
                        </button>
                    </div>

                    {/* Filtros */}
                    <div className={`bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-4 sm:p-5 ${filtrosVisibles ? 'block' : 'hidden sm:block'}`}>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Desde</label>
                                <input type="date" value={filtros.desde}
                                    onChange={e => setFiltros(f => ({ ...f, desde: e.target.value }))}
                                    className={inputClass} />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Hasta</label>
                                <input type="date" value={filtros.hasta}
                                    onChange={e => setFiltros(f => ({ ...f, hasta: e.target.value }))}
                                    className={inputClass} />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Vehículo</label>
                                <select value={filtros.tipo_vehiculo}
                                    onChange={e => setFiltros(f => ({ ...f, tipo_vehiculo: e.target.value }))}
                                    className={inputClass}>
                                    <option value="todos">Todos</option>
                                    <option value="carro">Carro</option>
                                    <option value="moto">Moto</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Pago</label>
                                <select value={filtros.estado_pago}
                                    onChange={e => setFiltros(f => ({ ...f, estado_pago: e.target.value }))}
                                    className={inputClass}>
                                    <option value="todos">Todos</option>
                                    <option value="pagado">Pagado</option>
                                    <option value="pendiente">Pendiente</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Vigilante</label>
                                <select value={filtros.vigilante_id}
                                    onChange={e => setFiltros(f => ({ ...f, vigilante_id: e.target.value }))}
                                    className={inputClass}>
                                    <option value="todos">Todos</option>
                                    {vigilantes.map(v => (
                                        <option key={v.id} value={v.id}>{v.nombre}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Placa</label>
                                <input placeholder="ABC123" value={filtros.placa}
                                    onChange={e => setFiltros(f => ({ ...f, placa: e.target.value.toUpperCase() }))}
                                    className={`${inputClass} uppercase`} />
                            </div>
                        </div>
                        <div className="flex gap-2 mt-3 sm:mt-4">
                            <button onClick={handleBuscar} disabled={isPending}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-900 text-white text-sm font-medium
                                           hover:bg-gray-800 active:scale-[0.98] transition-all disabled:opacity-50">
                                <Search size={15} />
                                {isPending ? 'Buscando...' : 'Buscar'}
                            </button>
                            {registros.length > 0 && (
                                <button onClick={handleCSV}
                                    className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-gray-200
                                               text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                                    <Download size={15} /> CSV
                                </button>
                            )}
                            <button onClick={() => setFiltrosVisibles(false)}
                                className="sm:hidden ml-auto px-3 py-2.5 text-gray-400 hover:text-gray-600">
                                <X size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Aviso de truncado */}
                    {truncado && (
                        <div className="flex items-center gap-2.5 px-4 py-3 bg-amber-50 border border-amber-100 rounded-xl">
                            <AlertTriangle size={15} className="text-amber-500 shrink-0" />
                            <p className="text-xs text-amber-700">
                                Se muestran los primeros {REPORTE_MAX_REGISTROS.toLocaleString()} de {total.toLocaleString()} registros.
                                Reduce el rango de fechas para ver resultados más precisos.
                            </p>
                        </div>
                    )}

                    {/* Resumen */}
                    {resumen && (
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                            {[
                                { label: 'Registros', value: resumen.totalRegistros, icon: <BarChart3 size={15} />, color: 'text-blue-500' },
                                { label: 'Ingresos', value: formatPesos(resumen.totalIngresos), icon: <TrendingUp size={15} />, color: 'text-emerald-500' },
                                { label: 'Carros', value: resumen.carros, icon: <Car size={15} />, color: 'text-gray-500' },
                                { label: 'Motos', value: resumen.motos, icon: <Car size={13} />, color: 'text-gray-500' },
                            ].map(({ label, value, icon, color }) => (
                                <div key={label} className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4 transition-all">
                                    <div className="flex items-center justify-between mb-1.5">
                                        <p className="text-xs text-gray-400 font-medium">{label}</p>
                                        <div className={color}>{icon}</div>
                                    </div>
                                    <p className="text-lg sm:text-xl font-bold text-gray-900 truncate">{value}</p>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Error de eliminación fuera del modal */}
                    {errorEliminar && (
                        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-100 rounded-xl">
                            <AlertTriangle size={14} className="text-red-400 shrink-0" />
                            <p className="text-xs text-red-600">{errorEliminar}</p>
                            <button onClick={() => setErrorEliminar('')} className="ml-auto text-red-300 hover:text-red-500">
                                <X size={14} />
                            </button>
                        </div>
                    )}

                    {/* Tabla */}
                    {buscado && (
                        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 overflow-hidden">
                            <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-100 flex items-center justify-between">
                                <p className="text-sm font-semibold text-gray-700">
                                    {registros.length === 0
                                        ? 'Sin resultados'
                                        : `${registros.length} registro${registros.length !== 1 ? 's' : ''}`}
                                </p>
                                <div className="flex items-center gap-3">
                                    {isPending && <span className="text-xs text-gray-400 animate-pulse">Actualizando…</span>}
                                    {/* Leyenda del botón eliminar solo visible para admin */}
                                    {esAdmin && registros.length > 0 && (
                                        <span className="hidden sm:flex items-center gap-1.5 text-[10px] text-gray-400 bg-gray-50 px-2 py-1 rounded-lg">
                                            <Trash2 size={10} className="text-red-400" />
                                            Solo administradora puede eliminar
                                        </span>
                                    )}
                                </div>
                            </div>

                            {registros.length > 0 && (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm min-w-[820px]">
                                        <thead>
                                            <tr className="bg-gray-50 border-b border-gray-100">
                                                {['Recibo', 'Placa', 'Tipo', 'Visita a', 'Entrada', 'Duración', 'Pago', 'Cobrado', 'Vig. Entrada', 'Vig. Salida',
                                                    ...(esAdmin ? [''] : [])
                                                ].map((h, i) => (
                                                    <th key={i} className="px-3 sm:px-4 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap">
                                                        {h}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {registros.map(r => (
                                                <tr key={r.id} className="hover:bg-gray-50/60 transition-colors group">
                                                    <td className="px-3 sm:px-4 py-3 font-mono font-bold text-gray-500 text-xs whitespace-nowrap">
                                                        #{r.numero_recibo}
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3 font-black text-gray-900 tracking-wider whitespace-nowrap">
                                                        {r.placa?.toUpperCase() || '—'}
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3">
                                                        <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 text-gray-600 capitalize">
                                                            {r.tipo_vehiculo}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3 text-gray-500 text-xs max-w-[100px] sm:max-w-[140px] truncate">
                                                        {r.visita_a || '—'}
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3 text-gray-500 text-xs whitespace-nowrap">
                                                        {formatFecha(r.fecha_entrada)}
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3">
                                                        <span className="flex items-center gap-1 text-xs text-gray-500 whitespace-nowrap">
                                                            <Clock size={11} className="text-gray-300" />
                                                            {duracion(r.fecha_entrada, r.fecha_salida)}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3">
                                                        {r.estado_pago === 'pagado'
                                                            ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 whitespace-nowrap">
                                                                <CheckCircle2 size={10} /> Pagado
                                                            </span>
                                                            : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-amber-700 whitespace-nowrap">
                                                                <Clock size={10} /> Pendiente
                                                            </span>
                                                        }
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3 text-right whitespace-nowrap">
                                                        <span className={`text-xs font-bold ${(r.valor_cobrado || 0) > 0 ? 'text-emerald-600' : 'text-gray-300'}`}>
                                                            {(r.valor_cobrado || 0) > 0 ? formatPesos(r.valor_cobrado) : 'Gratis'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3 text-xs text-gray-400 whitespace-nowrap">
                                                        {r.vigilante_entrada_nombre || '—'}
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3 text-xs text-gray-400 whitespace-nowrap">
                                                        {r.vigilante_salida_nombre || '—'}
                                                    </td>

                                                    {/* Botón eliminar — solo admin */}
                                                    {esAdmin && (
                                                        <td className="px-3 sm:px-4 py-3">
                                                            <button
                                                                onClick={() => { setErrorEliminar(''); setRegistroAEliminar(r) }}
                                                                className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50"
                                                                title="Eliminar registro"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </main>
            </div>

            {/* Modal confirmación eliminar */}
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

// Constante re-exportada para el aviso de truncado en la UI
const REPORTE_MAX_REGISTROS = 1000