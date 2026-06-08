'use client'

import { useState, useTransition, useEffect, useCallback } from 'react'
import { Sidebar } from '@/components/sidebar'
import { TopBar } from '@/components/top-bar'
import { getHistorialQR, type VehiculoEnTabla } from './actions'
import {
    QrCode, Car, Bike, LogIn, LogOut, Clock,
    ChevronLeft, ChevronRight, Search, X, Filter, CalendarDays, User, Building2
} from 'lucide-react'
import { hoyCol, fmtHoraCol, fmtFechaTextoCol } from '@/lib/utils'

// Colombia es UTC-5 fijo. Todos los cálculos de fecha se hacen
// desplazando manualmente para no depender de la zona del navegador.
const COL_OFFSET_MS = -5 * 60 * 60 * 1000

// ── Helpers ───────────────────────────────────────────────────
function hoy() {
    return hoyCol()
}

function fmtHora(iso: string) {
    return fmtHoraCol(iso)
}

function fmtFechaLarga(fecha: string) {
    const hoyStr = hoyCol()
    const ayerD = new Date(Date.now() + COL_OFFSET_MS - 86400000)
    const ayerStr = ayerD.toISOString().split('T')[0]
    if (fecha === hoyStr) return 'Hoy'
    if (fecha === ayerStr) return 'Ayer'
    return fmtFechaTextoCol(fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

function sumarDia(fecha: string, dias: number) {
    const d = new Date(fecha + 'T12:00:00')
    d.setDate(d.getDate() + dias)
    return d.toISOString().split('T')[0]
}

function duracion(entrada: string, salida: string) {
    const mins = Math.floor((new Date(salida).getTime() - new Date(entrada).getTime()) / 60000)
    if (mins < 60) return `${mins}m`
    return `${Math.floor(mins / 60)}h ${mins % 60 > 0 ? `${mins % 60}m` : ''}`.trim()
}

// ── Badge tipo vehículo ───────────────────────────────────────
function VehicleBadge({ tipo }: { tipo: string }) {
    const t = tipo.toLowerCase()
    if (t === 'carro') return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-600 text-xs font-medium">
            <Car size={11} /> Carro
        </span>
    )
    if (t === 'moto') return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 text-violet-600 text-xs font-medium">
            <Bike size={11} /> Moto
        </span>
    )
    return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 text-gray-500 text-xs font-medium">
            {tipo}
        </span>
    )
}

// ── Badge relación ────────────────────────────────────────────
function RelacionBadge({ relacion }: { relacion: string }) {
    if (relacion === 'arrendatario') return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-600 text-[10px] font-semibold uppercase tracking-wide">
            Arrend.
        </span>
    )
    if (relacion === 'propietario') return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600 text-[10px] font-semibold uppercase tracking-wide">
            Prop.
        </span>
    )
    return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 text-[10px] font-semibold uppercase tracking-wide">
            Visita
        </span>
    )
}

// ── Fila de la tabla ──────────────────────────────────────────
function FilaVehiculo({ v, index }: { v: VehiculoEnTabla; index: number }) {
    const activo = !!v.entrada && !v.salida
    const soloSalida = !v.entrada && !!v.salida

    return (
        <tr className={`border-b border-gray-50 transition-colors hover:bg-gray-50/60
            ${activo ? 'bg-emerald-50/30' : ''}`}>

            {/* # */}
            <td className="px-3 py-3.5 text-xs text-gray-300 font-mono w-8 text-center">
                {index + 1}
            </td>

            {/* Placa + tipo */}
            <td className="px-3 py-3.5">
                <p className="font-black text-gray-900 tracking-widest text-sm leading-none">
                    {v.placa}
                </p>
                <div className="mt-1">
                    <VehicleBadge tipo={v.tipo_vehiculo} />
                </div>
            </td>

            {/* Nombre + apto */}
            <td className="px-3 py-3.5 max-w-0">
                <div className="flex items-start gap-1.5">
                    <div className="min-w-0">
                        <p className="text-sm text-gray-800 font-semibold truncate">{v.nombre}</p>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <RelacionBadge relacion={v.relacion || ''} />
                            {v.torre && v.numero && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] text-gray-400">
                                    <Building2 size={9} />
                                    T{v.torre}-{v.numero}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </td>

            {/* Entrada */}
            <td className="px-3 py-3.5 w-36">
                {v.entrada ? (
                    <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                            <LogIn size={11} className="text-emerald-600" />
                        </div>
                        <div>
                            <p className="text-sm font-bold text-emerald-700">{fmtHora(v.entrada.fecha_acceso)}</p>
                            {activo && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-500 font-medium">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
                                    Adentro
                                </span>
                            )}
                        </div>
                    </div>
                ) : (
                    <span className="text-gray-200 text-xs">—</span>
                )}
            </td>

            {/* Salida */}
            <td className="px-3 py-3.5 w-36">
                {v.salida ? (
                    <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                            <LogOut size={11} className="text-gray-500" />
                        </div>
                        <div>
                            <p className="text-sm font-bold text-gray-600">{fmtHora(v.salida.fecha_acceso)}</p>
                            {v.entrada && v.salida && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-gray-400">
                                    <Clock size={9} />
                                    {duracion(v.entrada.fecha_acceso, v.salida.fecha_acceso)}
                                </span>
                            )}
                        </div>
                    </div>
                ) : (
                    v.entrada ? (
                        // Entró pero no ha salido — celda vacía limpia
                        <span className="text-gray-200 text-xs">—</span>
                    ) : (
                        // Solo tiene salida (entró un día anterior)
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                                <LogOut size={11} className="text-gray-500" />
                            </div>
                            <div>
                                <p className="text-sm font-bold text-gray-600">{fmtHora(v.salida!.fecha_acceso)}</p>
                                <span className="text-[10px] text-gray-400">Entró día anterior</span>
                            </div>
                        </div>
                    )
                )}
            </td>
        </tr>
    )
}

// ── Card móvil ────────────────────────────────────────────────
function CardVehiculo({ v }: { v: VehiculoEnTabla }) {
    const activo = !!v.entrada && !v.salida

    return (
        <div className={`rounded-2xl border p-4 space-y-3 transition-colors
            ${activo ? 'bg-emerald-50/50 border-emerald-100' : 'bg-white border-gray-100'}`}>

            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="font-black text-gray-900 tracking-widest text-base leading-none">{v.placa}</p>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        <VehicleBadge tipo={v.tipo_vehiculo} />
                        <RelacionBadge relacion={v.relacion || ''} />
                    </div>
                </div>
                {activo && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 font-semibold bg-emerald-100 px-2.5 py-1 rounded-full shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Adentro
                    </span>
                )}
            </div>

            <div className="flex items-center gap-1.5">
                <User size={12} className="text-gray-400 shrink-0" />
                <p className="text-sm text-gray-700 font-medium truncate">{v.nombre}</p>
                {v.torre && v.numero && (
                    <span className="text-xs text-gray-400 ml-auto shrink-0">T{v.torre}-{v.numero}</span>
                )}
            </div>

            <div className="grid grid-cols-2 gap-2">
                <div className={`rounded-xl p-3 ${v.entrada ? 'bg-emerald-50 border border-emerald-100' : 'bg-gray-50 border border-gray-100'}`}>
                    <div className="flex items-center gap-1 mb-1">
                        <LogIn size={10} className={v.entrada ? 'text-emerald-500' : 'text-gray-300'} />
                        <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wide">Entrada</p>
                    </div>
                    <p className={`text-sm font-bold ${v.entrada ? 'text-emerald-700' : 'text-gray-300'}`}>
                        {v.entrada ? fmtHora(v.entrada.fecha_acceso) : '—'}
                    </p>
                </div>
                <div className={`rounded-xl p-3 ${v.salida ? 'bg-gray-50 border border-gray-100' : 'bg-gray-50/50 border border-gray-50'}`}>
                    <div className="flex items-center gap-1 mb-1">
                        <LogOut size={10} className={v.salida ? 'text-gray-500' : 'text-gray-300'} />
                        <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wide">Salida</p>
                    </div>
                    <p className={`text-sm font-bold ${v.salida ? 'text-gray-700' : 'text-gray-200'}`}>
                        {v.salida ? fmtHora(v.salida.fecha_acceso) : '—'}
                    </p>
                    {v.entrada && v.salida && (
                        <p className="text-[10px] text-gray-400 mt-0.5 flex items-center gap-1">
                            <Clock size={9} />{duracion(v.entrada.fecha_acceso, v.salida.fecha_acceso)}
                        </p>
                    )}
                    {!v.entrada && v.salida && (
                        <p className="text-[10px] text-gray-400 mt-0.5">Entró día anterior</p>
                    )}
                </div>
            </div>
        </div>
    )
}

// ══════════════════════════════════════════════════════════════
export default function HistorialQRPage() {
    const [fecha, setFecha] = useState(hoy())
    const [tipoVehiculo, setTipoVehiculo] = useState('todos')
    const [placa, setPlaca] = useState('')
    const [vehiculos, setVehiculos] = useState<VehiculoEnTabla[]>([])
    const [cargado, setCargado] = useState(false)
    const [errorAcceso, setErrorAcceso] = useState<'no_auth' | 'no_admin' | null>(null)
    const [isPending, startTransition] = useTransition()

    const cargar = useCallback((f?: string, tv?: string, p?: string) => {
        const _fecha = f ?? fecha
        const _tv = tv ?? tipoVehiculo
        const _p = p ?? placa
        startTransition(async () => {
            const res = await getHistorialQR({ fecha: _fecha, tipo_vehiculo: _tv, placa: _p })
            if (res.error) {
                setErrorAcceso(res.error)
                setCargado(true)
                return
            }
            setVehiculos(res.vehiculos)
            setCargado(true)
        })
    }, [fecha, tipoVehiculo, placa])

    useEffect(() => { cargar() }, [])

    const cambiarFecha = (nueva: string) => {
        setFecha(nueva)
        cargar(nueva, tipoVehiculo, placa)
    }

    const cambiarTipo = (nuevo: string) => {
        setTipoVehiculo(nuevo)
        cargar(fecha, nuevo, placa)
    }

    const activos = vehiculos.filter(v => v.entrada && !v.salida)
    const completados = vehiculos.filter(v => v.salida)
    const soloSalida = vehiculos.filter(v => !v.entrada && v.salida)

    const esHoy = fecha === hoy()
    const esFuturo = fecha > hoy()

    return (
        <div className="min-h-dvh bg-[#f5f5f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Control de Propietarios" />
                <main className="p-3 sm:p-5 lg:p-8 space-y-4 fade-in">

                    {/* ── Header ─────────────────────────────────── */}
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-900 flex items-center gap-2">
                                <QrCode size={22} className="text-gray-500" />
                                Control de Propietarios
                            </h1>
                            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                                Movimientos diarios por vehículo
                            </p>
                        </div>
                    </div>

                    {/* ── Navegación de fecha ─────────────────────── */}
                    <div className="bg-white rounded-2xl border border-gray-100 p-3 sm:p-4">
                        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">

                            {/* Selector de fecha con flechas */}
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => cambiarFecha(sumarDia(fecha, -1))}
                                    className="w-9 h-9 rounded-xl border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:border-gray-300 transition-colors shrink-0">
                                    <ChevronLeft size={16} />
                                </button>

                                <div className="relative flex-1 sm:flex-none">
                                    <CalendarDays size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                    <input
                                        type="date"
                                        value={fecha}
                                        max={hoy()}
                                        onChange={e => cambiarFecha(e.target.value)}
                                        className="pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900 w-full sm:w-44"
                                    />
                                </div>

                                <button
                                    onClick={() => cambiarFecha(sumarDia(fecha, 1))}
                                    disabled={esHoy || esFuturo}
                                    className="w-9 h-9 rounded-xl border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:border-gray-300 transition-colors disabled:opacity-30 disabled:cursor-not-allowed shrink-0">
                                    <ChevronRight size={16} />
                                </button>
                            </div>

                            {/* Etiqueta del día */}
                            <div className="hidden sm:block flex-1">
                                <p className="text-sm font-semibold text-gray-700 capitalize">{fmtFechaLarga(fecha)}</p>
                                {esHoy && <p className="text-xs text-emerald-500">Actualizando en tiempo real</p>}
                            </div>

                            {/* Filtros rápidos */}
                            <div className="flex items-center gap-2">
                                {/* Tipo vehículo */}
                                <div className="flex rounded-xl border border-gray-200 overflow-hidden bg-gray-50 p-1 gap-1">
                                    {[
                                        { value: 'todos', label: 'Todos' },
                                        { value: 'carro', label: 'Carros' },
                                        { value: 'moto', label: 'Motos' },
                                    ].map(op => (
                                        <button
                                            key={op.value}
                                            onClick={() => cambiarTipo(op.value)}
                                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${tipoVehiculo === op.value
                                                ? 'bg-white text-gray-900 shadow-sm border border-gray-200'
                                                : 'text-gray-400 hover:text-gray-600'}`}>
                                            {op.label}
                                        </button>
                                    ))}
                                </div>

                                {/* Buscar placa */}
                                <div className="relative">
                                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        value={placa}
                                        onChange={e => setPlaca(e.target.value.toUpperCase())}
                                        onKeyDown={e => e.key === 'Enter' && cargar()}
                                        placeholder="Placa"
                                        className="pl-8 pr-3 py-2.5 text-xs rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 bg-white w-24 uppercase placeholder:normal-case placeholder:text-gray-300"
                                    />
                                    {placa && (
                                        <button onClick={() => { setPlaca(''); cargar(fecha, tipoVehiculo, '') }}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500">
                                            <X size={12} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Etiqueta móvil */}
                        <p className="sm:hidden text-sm font-semibold text-gray-700 capitalize mt-2">{fmtFechaLarga(fecha)}</p>
                    </div>

                    {/* ── Resumen rápido ──────────────────────────── */}
                    {cargado && vehiculos.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                            <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4 text-center">
                                <p className="text-2xl sm:text-3xl font-black text-gray-900">{vehiculos.length}</p>
                                <p className="text-xs text-gray-400 mt-0.5">Total</p>
                            </div>
                            <div className="bg-emerald-50 rounded-xl border border-emerald-100 p-3 sm:p-4 text-center">
                                <p className="text-2xl sm:text-3xl font-black text-emerald-600">{activos.length}</p>
                                <p className="text-xs text-emerald-500 mt-0.5">Adentro</p>
                            </div>
                            <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4 text-center">
                                <p className="text-2xl sm:text-3xl font-black text-gray-400">{completados.length}</p>
                                <p className="text-xs text-gray-400 mt-0.5">Salieron</p>
                            </div>
                        </div>
                    )}

                    {/* ── Tabla (desktop) / Cards (móvil) ──────────── */}
                    {cargado && errorAcceso && (
                        <div className="bg-white rounded-2xl border border-gray-100 flex flex-col items-center justify-center py-16 px-4">
                            <QrCode size={44} strokeWidth={1} className="text-gray-200 mb-3" />
                            <p className="text-sm font-semibold text-gray-500">
                                {errorAcceso === 'no_admin'
                                    ? 'Solo la administradora puede ver el historial QR'
                                    : 'Tu sesión expiró. Por favor vuelve a iniciar sesión.'}
                            </p>
                        </div>
                    )}
                    {isPending && (
                        <div className="bg-white rounded-2xl border border-gray-100 flex items-center justify-center py-16">
                            <div className="flex flex-col items-center gap-3">
                                <div className="w-6 h-6 border-2 border-gray-200 border-t-gray-600 rounded-full animate-spin" />
                                <p className="text-sm text-gray-400">Cargando...</p>
                            </div>
                        </div>
                    )}

                    {!isPending && cargado && !errorAcceso && vehiculos.length === 0 && (
                        <div className="bg-white rounded-2xl border border-gray-100 flex flex-col items-center justify-center py-16 px-4">
                            <QrCode size={44} strokeWidth={1} className="text-gray-200 mb-3" />
                            <p className="text-sm font-semibold text-gray-400">Sin movimientos este día</p>
                            <p className="text-xs text-gray-300 mt-1">No se registraron accesos QR en la fecha seleccionada</p>
                        </div>
                    )}

                    {!isPending && vehiculos.length > 0 && (
                        <>
                            {/* Desktop table */}
                            <div className="hidden md:block bg-white rounded-2xl border border-gray-100 overflow-hidden">

                                {/* Cabecera de fecha */}
                                <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <CalendarDays size={14} className="text-gray-400" />
                                        <span className="text-sm font-bold text-gray-800 capitalize">{fmtFechaLarga(fecha)}</span>
                                        {esHoy && (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                                En vivo
                                            </span>
                                        )}
                                    </div>
                                    <span className="text-xs text-gray-400">{vehiculos.length} vehículo{vehiculos.length !== 1 ? 's' : ''}</span>
                                </div>

                                <table className="w-full text-sm">
                                    <colgroup>
                                        <col style={{ width: '4%' }} />
                                        <col style={{ width: '15%' }} />
                                        <col style={{ width: '30%' }} />
                                        <col style={{ width: '25%' }} />
                                        <col style={{ width: '26%' }} />
                                    </colgroup>
                                    <thead>
                                        <tr className="bg-gray-50/80 border-b border-gray-100">
                                            {['#', 'Placa', 'Propietario / Arrendatario', 'Entrada', 'Salida'].map(h => (
                                                <th key={h} className="px-3 py-3 text-left text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                                                    {h}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {vehiculos.map((v, i) => (
                                            <FilaVehiculo key={`${v.placa}-${i}`} v={v} index={i} />
                                        ))}
                                    </tbody>
                                </table>

                                {/* Leyenda */}
                                <div className="px-5 py-3 border-t border-gray-50 flex items-center gap-4 flex-wrap">
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-3 h-3 rounded-full bg-emerald-100 border border-emerald-200" />
                                        <span className="text-[11px] text-gray-400">Fila verde = vehículo adentro actualmente</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] text-gray-300">—</span>
                                        <span className="text-[11px] text-gray-400">Guión = sin registro de entrada/salida ese día</span>
                                    </div>
                                    {soloSalida.length > 0 && (
                                        <div className="flex items-center gap-1.5">
                                            <LogOut size={10} className="text-gray-400" />
                                            <span className="text-[11px] text-gray-400">"Entró día anterior" = ingresó en fecha previa</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Mobile cards */}
                            <div className="md:hidden space-y-2.5">
                                {/* Cabecera fecha */}
                                <div className="flex items-center gap-2 px-1">
                                    <CalendarDays size={13} className="text-gray-400" />
                                    <span className="text-sm font-bold text-gray-800 capitalize">{fmtFechaLarga(fecha)}</span>
                                    {esHoy && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full ml-auto">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                            En vivo
                                        </span>
                                    )}
                                </div>
                                {vehiculos.map((v, i) => (
                                    <CardVehiculo key={`${v.placa}-${i}`} v={v} />
                                ))}
                            </div>
                        </>
                    )}

                </main>
            </div>
        </div>
    )
}