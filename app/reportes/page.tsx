'use client'

import { useState, useTransition, useEffect } from 'react'
import { TopBar } from '@/components/top-bar'
import { getReporteData, getVigilantes, type FiltrosReporte } from './actions'
import { Sidebar } from '@/components/sidebar'
import { BarChart3, TrendingUp, Search, Download, Clock, CheckCircle2, Car, SlidersHorizontal, X } from 'lucide-react'

type Registro = {
    id: string
    placa: string
    tipo_vehiculo: string
    visita_a: string
    fecha_entrada: string
    fecha_salida: string | null
    estado_registro: string
    valor_cobrado: number
    numero_recibo: number
    perfiles: { nombre: string } | null
    vigilante_entrada_nombre?: string | null
    vigilante_salida_nombre?: string | null
}

function hoy() { return new Date().toISOString().split('T')[0] }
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

export default function ReportesPage() {
    const [isPending, startTransition] = useTransition()
    const [registros, setRegistros] = useState<Registro[]>([])
    const [resumen, setResumen] = useState<any>(null)
    const [buscado, setBuscado] = useState(false)
    const [vigilantes, setVigilantes] = useState<any[]>([])
    const [filtrosVisibles, setFiltrosVisibles] = useState(false)

    const [filtros, setFiltros] = useState<FiltrosReporte>({
        desde: hoy(), hasta: hoy(),
        tipo_vehiculo: 'todos', placa: '', estado: 'todos', vigilante_id: 'todos',
    })

    useEffect(() => {
        getVigilantes().then(d => setVigilantes(d))
        startTransition(async () => {
            const r = await getReporteData({
                desde: hoy(), hasta: hoy(),
                tipo_vehiculo: 'todos', placa: '', estado: 'todos', vigilante_id: 'todos'
            })
            setRegistros(r.registros as Registro[])
            setResumen(r.resumen)
            setBuscado(true)
        })
    }, [])

    const handleBuscar = () => {
        startTransition(async () => {
            const r = await getReporteData(filtros)
            setRegistros(r.registros as Registro[])
            setResumen(r.resumen)
            setBuscado(true)
        })
    }

    const handleCSV = () => {
        if (!registros.length) return
        const headers = [
            'Recibo', 'Placa', 'Tipo', 'Visita a', 'Entrada', 'Salida',
            'Duración', 'Estado', 'Cobrado', 'Vig. Entrada', 'Vig. Salida'
        ]
        const rows = registros.map(r => [
            `#${r.numero_recibo}`,
            r.placa.toUpperCase(),
            r.tipo_vehiculo,
            r.visita_a || '',
            formatFecha(r.fecha_entrada),
            r.fecha_salida ? formatFecha(r.fecha_salida) : 'Adentro',
            duracion(r.fecha_entrada, r.fecha_salida),
            r.estado_registro,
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
        <div className="flex min-h-dvh bg-[#f5f5f5] overflow-x-hidden">
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden w-full lg:ml-60 lg:w-[calc(100%-240px)]">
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
                            <SlidersHorizontal size={14} />
                            Filtros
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
                                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1.5">Estado</label>
                                <select value={filtros.estado}
                                    onChange={e => setFiltros(f => ({ ...f, estado: e.target.value }))}
                                    className={inputClass}>
                                    <option value="todos">Todos</option>
                                    <option value="activo">Adentro</option>
                                    <option value="finalizado">Salieron</option>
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

                    {/* Resumen */}
                    {resumen && (
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                            {[
                                { label: 'Registros', value: resumen.totalRegistros, icon: <BarChart3 size={15} />, color: 'text-blue-500' },
                                { label: 'Ingresos', value: formatPesos(resumen.totalIngresos), icon: <TrendingUp size={15} />, color: 'text-emerald-500' },
                                { label: 'Carros', value: resumen.carros, icon: <Car size={15} />, color: 'text-gray-500' },
                                { label: 'Motos', value: resumen.motos, icon: <Car size={13} />, color: 'text-gray-500' },
                            ].map(({ label, value, icon, color }) => (
                                <div key={label} className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
                                    <div className="flex items-center justify-between mb-1.5">
                                        <p className="text-xs text-gray-400 font-medium">{label}</p>
                                        <div className={color}>{icon}</div>
                                    </div>
                                    <p className="text-lg sm:text-xl font-bold text-gray-900 truncate">{value}</p>
                                </div>
                            ))}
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
                                {isPending && <span className="text-xs text-gray-400 animate-pulse">Actualizando…</span>}
                            </div>

                            {registros.length > 0 && (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm min-w-[780px]">
                                        <thead>
                                            <tr className="bg-gray-50 border-b border-gray-100">
                                                {['Recibo', 'Placa', 'Tipo', 'Visita a', 'Entrada', 'Duración', 'Estado', 'Cobrado', 'Vig. Entrada', 'Vig. Salida'].map(h => (
                                                    <th key={h} className="px-3 sm:px-4 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap">
                                                        {h}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {registros.map(r => (
                                                <tr key={r.id} className="hover:bg-gray-50/50 transition-colors">
                                                    <td className="px-3 sm:px-4 py-3 font-mono font-bold text-gray-500 text-xs">
                                                        #{r.numero_recibo}
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-3 font-black text-gray-900 tracking-wider whitespace-nowrap">
                                                        {r.placa.toUpperCase()}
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
                                                        {r.estado_registro === 'activo'
                                                            ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 whitespace-nowrap">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block shrink-0" /> Adentro
                                                            </span>
                                                            : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 text-gray-500 whitespace-nowrap">
                                                                <CheckCircle2 size={10} /> Salió
                                                            </span>}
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
        </div>
    )
}