'use client'

import { useState, useEffect, useTransition, useRef, useCallback } from 'react'
import { TopBar } from '@/components/top-bar'
import { useReactToPrint } from 'react-to-print'
import ThermalPrintButton from '@/components/thermal-print-button'
import { getHistorial, type FiltrosHistorial } from './actions'
import { hoyCol, fmtHoraCol, fmtFechaTextoCol } from '@/lib/utils'
import { Sidebar } from '@/components/sidebar'
import { ReciboPrint } from '@/components/recibo-print'
import {
    History, Search, Clock, CheckCircle2,
    AlertCircle, X, Car, Bike, Receipt, Filter
} from 'lucide-react'

// ── Helpers ───────────────────────────────────────────────────
const COL_OFFSET_MS = -5 * 60 * 60 * 1000

function hoy() { return hoyCol() }

function fmtPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function duracion(entrada: string, salida: string) {
    const mins = Math.floor((new Date(salida).getTime() - new Date(entrada).getTime()) / 60000)
    if (mins < 60) return `${mins}m`
    return `${Math.floor(mins / 60)}h ${mins % 60 > 0 ? `${mins % 60}m` : ''}`.trim()
}
function fmtHora(iso: string) {
    return fmtHoraCol(iso)
}
function fechaLocal(iso: string) {
    const d = new Date(new Date(iso).getTime() + COL_OFFSET_MS)
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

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
    vigilante_nombre: string
    vigilante_entrada_nombre: string | null
    vigilante_salida_nombre: string | null
}

function nomVigEntrada(r: Registro) {
    return r.vigilante_entrada_nombre || r.vigilante_nombre || '—'
}
function nomVigSalida(r: Registro) {
    return r.vigilante_salida_nombre || '—'
}

// ── Tarjeta de registro ───────────────────────────────────────
function TarjetaRegistro({ r }: { r: Registro }) {
    const [modalAbierto, setModalAbierto] = useState(false)
    const fallbackRef = useRef<HTMLDivElement>(null)
    const handleFallbackPrint = useReactToPrint({
        contentRef: fallbackRef,
        documentTitle: `Recibo_${r.placa}_${r.numero_recibo}`,
    })

    const pagado = r.estado_pago !== 'pendiente'
    const esCarro = r.tipo_vehiculo?.toLowerCase() === 'carro'
    const tieneValor = (r.valor_cobrado || 0) > 0

    return (
        <>
            {/* Tarjeta */}
            <div className={`
                relative rounded-2xl border overflow-hidden transition-all duration-200
                hover:shadow-md hover:-translate-y-0.5 group
                ${pagado
                    ? 'bg-white border-gray-100'
                    : 'bg-amber-50/60 border-amber-100'}
            `}>
                {/* Franja superior de color por tipo vehículo */}
                <div className={`h-1 w-full ${esCarro ? 'bg-blue-400' : 'bg-violet-400'}`} />

                <div className="p-4 space-y-3">
                    {/* Fila 1: Placa + estado pago */}
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <p className="font-black text-gray-900 tracking-widest text-xl leading-none">
                                {r.placa?.toUpperCase() || '—'}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1.5">
                                {esCarro
                                    ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-600 text-xs font-semibold"><Car size={10} />Carro</span>
                                    : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 text-violet-600 text-xs font-semibold"><Bike size={10} />Moto</span>
                                }
                                <span className="text-xs text-gray-300 font-mono">#{r.numero_recibo}</span>
                            </div>
                        </div>
                        <div className="text-right shrink-0">
                            <p className={`text-lg font-black leading-none ${tieneValor ? 'text-gray-900' : 'text-gray-300'}`}>
                                {tieneValor ? fmtPesos(r.valor_cobrado) : 'Gratis'}
                            </p>
                            <span className={`inline-flex items-center gap-1 text-xs font-semibold mt-1
                                ${pagado ? 'text-emerald-600' : 'text-amber-600'}`}>
                                {pagado
                                    ? <><CheckCircle2 size={11} />Pagado</>
                                    : <><AlertCircle size={11} />Pendiente</>
                                }
                            </span>
                        </div>
                    </div>

                    {/* Fila 2: Horarios */}
                    <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-gray-50 px-3 py-2.5">
                            <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-0.5">Entrada</p>
                            <p className="text-sm font-bold text-gray-800">{fmtHora(r.fecha_entrada)}</p>
                        </div>
                        <div className="rounded-xl bg-gray-50 px-3 py-2.5">
                            <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-0.5">Salida</p>
                            <p className="text-sm font-bold text-gray-800">{fmtHora(r.fecha_salida)}</p>
                        </div>
                    </div>

                    {/* Fila 3: Duración + vigilante */}
                    <div className="flex items-center justify-between text-xs text-gray-400">
                        <span className="flex items-center gap-1">
                            <Clock size={11} />
                            {duracion(r.fecha_entrada, r.fecha_salida)}
                        </span>
                        <span className="truncate ml-2 text-right max-w-[60%]">
                            {nomVigEntrada(r)}
                        </span>
                    </div>

                    {/* Motivo pendiente */}
                    {r.motivo_pendiente && (
                        <div className="flex items-start gap-1.5 rounded-lg bg-amber-100/80 px-2.5 py-2">
                            <AlertCircle size={11} className="text-amber-500 mt-0.5 shrink-0" />
                            <p className="text-xs text-amber-700 leading-tight">{r.motivo_pendiente}</p>
                        </div>
                    )}

                    {/* Botón reimprimir */}
                    {tieneValor && (
                        <button
                            onClick={() => setModalAbierto(true)}
                            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl
                                border border-gray-200 text-xs font-semibold text-gray-600
                                hover:bg-gray-50 hover:border-gray-300 hover:text-gray-900
                                active:scale-[0.98] transition-all"
                        >
                            <Receipt size={13} />
                            Reimprimir recibo
                        </button>
                    )}
                </div>
            </div>

            {/* Modal de impresión */}
            {modalAbierto && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setModalAbierto(false)} />
                    <div className="relative w-full sm:max-w-sm bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
                        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100">
                            <div>
                                <h2 className="font-bold text-gray-900 text-base">Reimprimir recibo</h2>
                                <p className="text-xs text-gray-400 mt-0.5">
                                    {r.placa} · #{r.numero_recibo} · {fmtPesos(r.valor_cobrado)}
                                </p>
                            </div>
                            <button onClick={() => setModalAbierto(false)}
                                className="p-2 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors">
                                <X size={18} />
                            </button>
                        </div>
                        <div className="px-5 py-5">
                            <ThermalPrintButton
                                datos={{
                                    placa: r.placa || '',
                                    tipo_vehiculo: r.tipo_vehiculo || '',
                                    visita_a: r.visita_a,
                                    fecha_entrada: r.fecha_entrada,
                                    fecha_salida: r.fecha_salida,
                                    numero_recibo: r.numero_recibo,
                                    total: r.valor_cobrado || 0,
                                    estado_pago: r.estado_pago,
                                    motivo_pendiente: r.motivo_pendiente,
                                    vigilanteEntrada: nomVigEntrada(r),
                                    vigilanteSalida: nomVigSalida(r),
                                }}
                                onFallback={() => handleFallbackPrint()}
                            />
                        </div>
                    </div>
                    {/* Nodo oculto para fallback browser print */}
                    <div className="hidden">
                        <div ref={fallbackRef}>
                            <ReciboPrint
                                data={r}
                                total={r.valor_cobrado || 0}
                                vigilanteEntrada={nomVigEntrada(r)}
                                vigilanteSalida={nomVigSalida(r)}
                            />
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}

// ══════════════════════════════════════════════════════════════
export default function HistorialPage() {
    const [registros, setRegistros] = useState<Registro[]>([])
    const [isPending, startTransition] = useTransition()
    const [cargado, setCargado] = useState(false)

    // Filtro: solo placa. Fecha siempre = hoy.
    const [placa, setPlaca] = useState('')
    const [buscandoPorPlaca, setBuscandoPorPlaca] = useState(false)

    const cargarHoy = useCallback((placaFiltro = '') => {
        const filtros: FiltrosHistorial = {
            desde: hoy(),
            hasta: hoy(),
            placa: placaFiltro || undefined,
            tipo_vehiculo: 'todos',
            estado_pago: 'todos',
            vigilante_id: 'todos',
        }
        startTransition(async () => {
            const data = await getHistorial(filtros)
            setRegistros(data.registros as Registro[])
            setCargado(true)
        })
    }, [])

    useEffect(() => { cargarHoy() }, [])

    const handleBuscar = () => {
        setBuscandoPorPlaca(!!placa.trim())
        cargarHoy(placa.trim())
    }

    const handleLimpiar = () => {
        setPlaca('')
        setBuscandoPorPlaca(false)
        cargarHoy('')
    }

    // Métricas del día
    const totalCobrado = registros.reduce((s, r) => s + (r.valor_cobrado || 0), 0)
    const countPagado = registros.filter(r => r.estado_pago !== 'pendiente').length
    const countPendiente = registros.filter(r => r.estado_pago === 'pendiente').length
    const countCarros = registros.filter(r => r.tipo_vehiculo?.toLowerCase() === 'carro').length
    const countMotos = registros.filter(r => r.tipo_vehiculo?.toLowerCase() === 'moto').length

    // Fecha legible de hoy
    const fechaHoyTexto = fmtFechaTextoCol(hoy(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

    return (
        <div className="min-h-dvh bg-[#f0f2f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Historial" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 fade-in">

                    {/* ── Header ─────────────────────────────────────── */}
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-gray-900 flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-gray-900 flex items-center justify-center shrink-0">
                                    <History size={16} className="text-white" />
                                </div>
                                Historial de hoy
                            </h1>
                            <p className="text-xs sm:text-sm text-gray-500 mt-1 ml-10 capitalize">
                                {fechaHoyTexto}
                            </p>
                        </div>
                    </div>

                    {/* ── Métricas del día ──────────────────────────── */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                        {/* Total cobrado — destacado */}
                        <div className="col-span-2 lg:col-span-1 bg-gray-900 rounded-2xl p-4 sm:p-5 flex items-center gap-4">
                            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                                <Receipt size={18} className="text-white" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs text-white/50 font-medium">Total cobrado</p>
                                <p className="text-xl sm:text-2xl font-black text-white leading-none mt-0.5 truncate">
                                    {fmtPesos(totalCobrado)}
                                </p>
                            </div>
                        </div>

                        <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5">
                            <p className="text-xs text-gray-400 font-medium">Registros</p>
                            <p className="text-3xl font-black text-gray-900 mt-0.5 tabular-nums">{registros.length}</p>
                            <div className="flex items-center gap-2 mt-1.5">
                                <span className="inline-flex items-center gap-1 text-[11px] text-blue-500 font-semibold">
                                    <Car size={10} />{countCarros}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] text-violet-500 font-semibold">
                                    <Bike size={10} />{countMotos}
                                </span>
                            </div>
                        </div>

                        <div className="bg-emerald-50 rounded-2xl border border-emerald-100 p-4 sm:p-5">
                            <p className="text-xs text-emerald-600 font-medium">Pagados</p>
                            <p className="text-3xl font-black text-emerald-700 mt-0.5 tabular-nums">{countPagado}</p>
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-500 font-semibold mt-1.5">
                                <CheckCircle2 size={10} />Al día
                            </span>
                        </div>

                        <div className={`rounded-2xl border p-4 sm:p-5
                            ${countPendiente > 0 ? 'bg-amber-50 border-amber-100' : 'bg-white border-gray-100'}`}>
                            <p className={`text-xs font-medium ${countPendiente > 0 ? 'text-amber-600' : 'text-gray-400'}`}>Pendientes</p>
                            <p className={`text-3xl font-black mt-0.5 tabular-nums ${countPendiente > 0 ? 'text-amber-700' : 'text-gray-300'}`}>
                                {countPendiente}
                            </p>
                            {countPendiente > 0 && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-amber-500 font-semibold mt-1.5">
                                    <AlertCircle size={10} />Por cobrar
                                </span>
                            )}
                        </div>
                    </div>

                    {/* ── Barra de búsqueda por placa ───────────────── */}
                    <div className="bg-white rounded-2xl border border-gray-100 p-3 sm:p-4">
                        <div className="flex gap-2 items-center">
                            <div className="relative flex-1 sm:max-w-xs">
                                <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    value={placa}
                                    onChange={e => setPlaca(e.target.value.toUpperCase())}
                                    onKeyDown={e => e.key === 'Enter' && handleBuscar()}
                                    placeholder="Buscar por placa…"
                                    className="w-full pl-9 pr-4 py-2.5 text-sm rounded-xl border border-gray-200
                                        focus:outline-none focus:border-gray-400 bg-gray-50 text-gray-900
                                        uppercase placeholder:normal-case placeholder:text-gray-300 transition-colors"
                                />
                                {placa && (
                                    <button onClick={handleLimpiar}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500 transition-colors">
                                        <X size={14} />
                                    </button>
                                )}
                            </div>
                            <button
                                onClick={handleBuscar}
                                disabled={isPending}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 text-white
                                    text-sm font-semibold hover:bg-gray-800 active:scale-[0.97]
                                    transition-all disabled:opacity-50 shrink-0"
                            >
                                <Search size={14} />
                                <span className="hidden sm:inline">Buscar</span>
                            </button>
                            {buscandoPorPlaca && (
                                <button onClick={handleLimpiar}
                                    className="px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-500
                                        hover:bg-gray-50 transition-colors flex items-center gap-1.5 shrink-0">
                                    <X size={13} />
                                    <span className="hidden sm:inline">Limpiar</span>
                                </button>
                            )}
                        </div>
                        {buscandoPorPlaca && (
                            <p className="text-xs text-gray-400 mt-2 ml-1">
                                Mostrando resultados para <span className="font-bold text-gray-700 tracking-wider">{placa}</span>
                            </p>
                        )}
                    </div>

                    {/* ── Estado: cargando ───────────────────────────── */}
                    {isPending && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {[1, 2, 3].map(i => (
                                <div key={i} className="bg-white rounded-2xl border border-gray-100 p-4 h-48 animate-pulse">
                                    <div className="h-1 w-full bg-gray-100 rounded mb-4" />
                                    <div className="h-6 w-24 bg-gray-100 rounded mb-2" />
                                    <div className="h-4 w-16 bg-gray-100 rounded mb-4" />
                                    <div className="grid grid-cols-2 gap-2">
                                        <div className="h-14 bg-gray-100 rounded-xl" />
                                        <div className="h-14 bg-gray-100 rounded-xl" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* ── Estado: sin registros ──────────────────────── */}
                    {!isPending && cargado && registros.length === 0 && (
                        <div className="bg-white rounded-2xl border border-gray-100 flex flex-col items-center justify-center py-16 px-4">
                            <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mb-4">
                                <History size={28} strokeWidth={1.5} className="text-gray-300" />
                            </div>
                            <p className="text-sm font-semibold text-gray-500 text-center">
                                {buscandoPorPlaca
                                    ? `No hay registros con placa "${placa}" hoy`
                                    : 'Sin registros finalizados hoy todavía'
                                }
                            </p>
                            <p className="text-xs text-gray-400 mt-1 text-center">
                                Los registros aparecen aquí al registrar la salida del vehículo
                            </p>
                        </div>
                    )}

                    {/* ── Grid de tarjetas ───────────────────────────── */}
                    {!isPending && registros.length > 0 && (
                        <>
                            {/* Contador */}
                            <div className="flex items-center justify-between px-1">
                                <p className="text-xs text-gray-400 font-medium">
                                    {registros.length} registro{registros.length !== 1 ? 's' : ''}
                                    {buscandoPorPlaca && ` · placa "${placa}"`}
                                </p>
                                <div className="flex items-center gap-3">
                                    <span className="inline-flex items-center gap-1 text-[11px] text-blue-500 font-semibold">
                                        <div className="w-2 h-2 rounded-sm bg-blue-400" />Carros
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11px] text-violet-500 font-semibold">
                                        <div className="w-2 h-2 rounded-sm bg-violet-400" />Motos
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {registros.map(r => (
                                    <TarjetaRegistro key={r.id} r={r} />
                                ))}
                            </div>
                        </>
                    )}

                </main>
            </div>
        </div>
    )
}