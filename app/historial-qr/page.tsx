'use client'

import { useState, useTransition, useEffect, useCallback } from 'react'
import { Sidebar } from '@/components/sidebar'
import { TopBar } from '@/components/top-bar'
import { getHistorialQR, type VehiculoEnTabla } from './actions'
import {
    Car, Bike, LogIn, LogOut, Clock,
    ChevronLeft, ChevronRight, Search, X, CalendarDays,
    User, Building2, ShieldCheck, AlertCircle
} from 'lucide-react'
import { hoyCol, fmtHoraCol, fmtFechaTextoCol } from '@/lib/utils'

// ── Helpers ───────────────────────────────────────────────────
function sumarDia(fecha: string, dias: number) {
    const d = new Date(fecha + 'T12:00:00')
    d.setDate(d.getDate() + dias)
    return d.toISOString().split('T')[0]
}

function fmtFechaLarga(fecha: string) {
    const hoyStr = hoyCol()
    const ayerStr = sumarDia(hoyStr, -1)
    if (fecha === hoyStr) return 'Hoy'
    if (fecha === ayerStr) return 'Ayer'
    return fmtFechaTextoCol(fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

function duracion(entrada: string, salida: string) {
    const mins = Math.floor((new Date(salida).getTime() - new Date(entrada).getTime()) / 60000)
    if (mins < 60) return `${mins}m`
    return `${Math.floor(mins / 60)}h${mins % 60 > 0 ? ` ${mins % 60}m` : ''}`
}

// ── Tarjeta de vehículo ───────────────────────────────────────
function TarjetaVehiculo({ v }: { v: VehiculoEnTabla }) {
    const activo = !!v.entrada && !v.salida
    const soloSalida = !v.entrada && !!v.salida
    const esCarro = v.tipo_vehiculo?.toLowerCase() === 'carro'
    const esPropietario = v.relacion === 'propietario'
    const esArrendatario = v.relacion === 'arrendatario'

    // Color de acento según relación
    const accentBg = esPropietario
        ? 'bg-indigo-500'
        : esArrendatario
            ? 'bg-amber-500'
            : 'bg-sky-500'

    const accentText = esPropietario
        ? 'text-indigo-600'
        : esArrendatario
            ? 'text-amber-600'
            : 'text-sky-600'

    const accentBgLight = esPropietario
        ? 'bg-indigo-50'
        : esArrendatario
            ? 'bg-amber-50 dark:bg-amber-500/10'
            : 'bg-sky-50'

    const accentBorder = esPropietario
        ? 'border-indigo-100'
        : esArrendatario
            ? 'border-amber-100 dark:border-amber-800/40'
            : 'border-sky-100'

    const relacionLabel = esPropietario ? 'Propietario' : esArrendatario ? 'Arrendatario' : 'Visitante'

    return (
        <div className={`
            relative rounded-2xl border overflow-hidden transition-all duration-200
            ${activo
                ? 'bg-white dark:bg-neutral-900 border-emerald-200 dark:border-emerald-800/40 shadow-sm shadow-emerald-100'
                : 'bg-white dark:bg-neutral-900 border-gray-100 dark:border-neutral-800'}
        `}>
            {/* Franja de color izquierda */}
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${activo ? 'bg-emerald-400' : accentBg} opacity-70`} />

            <div className="pl-4 pr-4 py-4">
                {/* Fila superior: placa + badge estado */}
                <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2.5">
                        {/* Ícono tipo vehículo */}
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${esCarro ? 'bg-blue-50 dark:bg-blue-500/10' : 'bg-violet-50 dark:bg-violet-500/10'}`}>
                            {esCarro
                                ? <Car size={16} className="text-blue-500" />
                                : <Bike size={16} className="text-violet-500" />}
                        </div>
                        <div>
                            <p className="font-black text-gray-900 dark:text-gray-100 tracking-widest text-base leading-none">{v.placa}</p>
                            <p className={`text-[10px] font-semibold mt-1 ${esCarro ? 'text-blue-400' : 'text-violet-400'}`}>
                                {esCarro ? 'Carro' : 'Moto'}
                            </p>
                        </div>
                    </div>

                    {/* Badge estado */}
                    {activo ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-100 dark:bg-emerald-500/15 px-2.5 py-1 rounded-full shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Adentro
                        </span>
                    ) : soloSalida ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-neutral-800 px-2.5 py-1 rounded-full shrink-0">
                            Entró día ant.
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-neutral-800/60 px-2.5 py-1 rounded-full shrink-0 border border-gray-100 dark:border-neutral-800">
                            Completado
                        </span>
                    )}
                </div>

                {/* Propietario / Relación / Apto */}
                <div className={`flex items-center gap-2 rounded-xl px-3 py-2 mb-3 ${accentBgLight} border ${accentBorder}`}>
                    <User size={12} className={`${accentText} shrink-0`} />
                    <p className={`text-xs font-semibold ${accentText} truncate flex-1`}>{v.nombre}</p>
                    <span className={`text-[10px] font-bold ${accentText} shrink-0 opacity-70`}>{relacionLabel}</span>
                    {v.torre && v.numero && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-gray-400 dark:text-gray-500 shrink-0 ml-1">
                            <Building2 size={9} />
                            T{v.torre}-{v.numero}
                        </span>
                    )}
                </div>

                {/* Salida → Entrada (en ese orden) */}
                <div className="grid grid-cols-2 gap-2">
                    {/* SALIDA primero */}
                    <div className={`rounded-xl p-3 ${v.salida ? 'bg-rose-50 border border-rose-100' : 'bg-gray-50 dark:bg-neutral-800/60 border border-gray-100 dark:border-neutral-800'}`}>
                        <div className="flex items-center gap-1 mb-1.5">
                            <LogOut size={10} className={v.salida ? 'text-rose-400' : 'text-gray-300 dark:text-gray-600'} />
                            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wide">Salida</p>
                        </div>
                        {v.salida ? (
                            <>
                                <p className="text-sm font-black text-rose-600 leading-none">
                                    {fmtHoraCol(v.salida.fecha_acceso)}
                                </p>
                                {v.entrada && v.salida && (
                                    <p className="text-[10px] text-rose-400 mt-1 flex items-center gap-1">
                                        <Clock size={9} />{duracion(v.entrada.fecha_acceso, v.salida.fecha_acceso)}
                                    </p>
                                )}
                            </>
                        ) : (
                            <p className="text-sm font-bold text-gray-200 dark:text-gray-700">—</p>
                        )}
                    </div>

                    {/* ENTRADA después */}
                    <div className={`rounded-xl p-3 ${v.entrada ? 'bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-800/40' : 'bg-gray-50 dark:bg-neutral-800/60 border border-gray-100 dark:border-neutral-800'}`}>
                        <div className="flex items-center gap-1 mb-1.5">
                            <LogIn size={10} className={v.entrada ? 'text-emerald-500' : 'text-gray-300 dark:text-gray-600'} />
                            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wide">Entrada</p>
                        </div>
                        {v.entrada ? (
                            <>
                                <p className="text-sm font-black text-emerald-600 leading-none">
                                    {fmtHoraCol(v.entrada.fecha_acceso)}
                                </p>
                                {activo && (
                                    <p className="text-[10px] text-emerald-500 mt-1 flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
                                        En parqueadero
                                    </p>
                                )}
                            </>
                        ) : (
                            <p className="text-sm font-bold text-gray-200 dark:text-gray-700">—</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}

// ── Skeleton de carga ─────────────────────────────────────────
function SkeletonCard() {
    return (
        <div className="rounded-2xl border border-gray-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 animate-pulse overflow-hidden relative">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-gray-100 dark:bg-neutral-800" />
            <div className="pl-1">
                <div className="flex items-center gap-2.5 mb-3">
                    <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-neutral-800 shrink-0" />
                    <div className="space-y-1.5">
                        <div className="h-4 w-24 bg-gray-100 dark:bg-neutral-800 rounded" />
                        <div className="h-2.5 w-10 bg-gray-100 dark:bg-neutral-800 rounded" />
                    </div>
                </div>
                <div className="h-8 bg-gray-100 dark:bg-neutral-800 rounded-xl mb-3" />
                <div className="grid grid-cols-2 gap-2">
                    <div className="h-14 bg-gray-100 dark:bg-neutral-800 rounded-xl" />
                    <div className="h-14 bg-gray-100 dark:bg-neutral-800 rounded-xl" />
                </div>
            </div>
        </div>
    )
}

// ══════════════════════════════════════════════════════════════
export default function ControlPropietariosPage() {
    const [fecha, setFecha] = useState(hoyCol())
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
            if (res.error) { setErrorAcceso(res.error); setCargado(true); return }
            setVehiculos(res.vehiculos)
            setCargado(true)
        })
    }, [fecha, tipoVehiculo, placa])

    useEffect(() => { cargar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

    const cambiarFecha = (nueva: string) => { setFecha(nueva); cargar(nueva, tipoVehiculo, placa) }
    const cambiarTipo = (nuevo: string) => { setTipoVehiculo(nuevo); cargar(fecha, nuevo, placa) }

    const esHoy = fecha === hoyCol()
    const esFuturo = fecha > hoyCol()

    const activos = vehiculos.filter(v => v.entrada && !v.salida)
    const completados = vehiculos.filter(v => !!v.salida)
    const carros = vehiculos.filter(v => v.tipo_vehiculo?.toLowerCase() === 'carro')

    const mostrarSkeleton = isPending || !cargado

    return (
        <div className="min-h-dvh bg-[#f0f2f5]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-60">
                <TopBar titulo="Control de Propietarios" />

                <main className="p-3 sm:p-5 lg:p-6 space-y-4 fade-in">

                    {/* ── Controles ──────────────────────────────── */}
                    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 shadow-sm p-3 sm:p-4">
                        <div className="flex flex-wrap gap-2 items-center">

                            {/* Fecha */}
                            <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                    onClick={() => cambiarFecha(sumarDia(fecha, -1))}
                                    className="w-8 h-8 rounded-lg border border-gray-200 dark:border-neutral-700 flex items-center justify-center text-gray-400 dark:text-gray-500 hover:bg-gray-50 dark:bg-neutral-800/60 hover:text-gray-700 dark:text-gray-300 transition-colors">
                                    <ChevronLeft size={14} />
                                </button>
                                <div className="relative">
                                    <CalendarDays size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 pointer-events-none" />
                                    <input
                                        type="date"
                                        value={fecha}
                                        max={hoyCol()}
                                        onChange={e => cambiarFecha(e.target.value)}
                                        className="pl-8 pr-3 py-2 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-indigo-300 bg-white dark:bg-neutral-900 text-gray-800 dark:text-gray-200 font-semibold w-40"
                                    />
                                </div>
                                <button
                                    onClick={() => cambiarFecha(sumarDia(fecha, 1))}
                                    disabled={esHoy || esFuturo}
                                    className="w-8 h-8 rounded-lg border border-gray-200 dark:border-neutral-700 flex items-center justify-center text-gray-400 dark:text-gray-500 hover:bg-gray-50 dark:bg-neutral-800/60 hover:text-gray-700 dark:text-gray-300 transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
                                    <ChevronRight size={14} />
                                </button>
                            </div>

                            {/* Etiqueta del día */}
                            <div className="flex items-center gap-2 min-w-0">
                                <p className="text-sm font-bold text-gray-700 dark:text-gray-300 capitalize truncate">{fmtFechaLarga(fecha)}</p>
                                {esHoy && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-800/40 px-2 py-0.5 rounded-full shrink-0">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                        En vivo
                                    </span>
                                )}
                            </div>

                            {/* Spacer */}
                            <div className="flex-1" />

                            {/* Filtro tipo */}
                            <div className="flex items-center bg-gray-50 dark:bg-neutral-800/60 border border-gray-200 dark:border-neutral-700 rounded-lg p-0.5 gap-0.5 shrink-0">
                                {[
                                    { value: 'todos', label: 'Todos' },
                                    { value: 'carro', label: 'Carros' },
                                    { value: 'moto', label: 'Motos' },
                                ].map(op => (
                                    <button key={op.value} onClick={() => cambiarTipo(op.value)}
                                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-all ${tipoVehiculo === op.value
                                            ? 'bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100 shadow-sm border border-gray-200 dark:border-neutral-700'
                                            : 'text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:text-gray-400'}`}>
                                        {op.label}
                                    </button>
                                ))}
                            </div>

                            {/* Buscar placa */}
                            <div className="relative shrink-0">
                                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                                <input
                                    value={placa}
                                    onChange={e => setPlaca(e.target.value.toUpperCase())}
                                    onKeyDown={e => e.key === 'Enter' && cargar()}
                                    placeholder="Placa…"
                                    className="pl-7 pr-7 py-2 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 focus:outline-none focus:border-indigo-300 bg-white dark:bg-neutral-900 w-28 uppercase placeholder:normal-case placeholder:text-gray-300 dark:text-gray-600"
                                />
                                {placa && (
                                    <button onClick={() => { setPlaca(''); cargar(fecha, tipoVehiculo, '') }}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-300 dark:text-gray-600 hover:text-gray-600 dark:text-gray-400">
                                        <X size={12} />
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ── Métricas ───────────────────────────────── */}
                    <div className="grid grid-cols-4 gap-2 sm:gap-3">
                        <div className="bg-white dark:bg-neutral-900 rounded-xl border border-gray-100 dark:border-neutral-800 p-3 sm:p-4 text-center">
                            <p className="text-xl sm:text-2xl font-black text-gray-900 dark:text-gray-100">{mostrarSkeleton ? '—' : vehiculos.length}</p>
                            <p className="text-[10px] sm:text-xs text-gray-400 dark:text-gray-500 mt-0.5 font-medium">Total</p>
                        </div>
                        <div className="bg-emerald-50 dark:bg-emerald-500/10 rounded-xl border border-emerald-100 dark:border-emerald-800/40 p-3 sm:p-4 text-center">
                            <p className="text-xl sm:text-2xl font-black text-emerald-600">{mostrarSkeleton ? '—' : activos.length}</p>
                            <p className="text-[10px] sm:text-xs text-emerald-500 mt-0.5 font-medium">Adentro</p>
                        </div>
                        <div className="bg-rose-50 rounded-xl border border-rose-100 p-3 sm:p-4 text-center">
                            <p className="text-xl sm:text-2xl font-black text-rose-500">{mostrarSkeleton ? '—' : completados.length}</p>
                            <p className="text-[10px] sm:text-xs text-rose-400 mt-0.5 font-medium">Salieron</p>
                        </div>
                        <div className="bg-blue-50 dark:bg-blue-500/10 rounded-xl border border-blue-100 dark:border-blue-800/40 p-3 sm:p-4 text-center">
                            <p className="text-xl sm:text-2xl font-black text-blue-500">{mostrarSkeleton ? '—' : carros.length}</p>
                            <p className="text-[10px] sm:text-xs text-blue-400 mt-0.5 font-medium">Carros</p>
                        </div>
                    </div>

                    {/* ── Error de acceso ────────────────────────── */}
                    {cargado && errorAcceso && (
                        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 flex flex-col items-center justify-center py-16 px-4 gap-3">
                            <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center">
                                <AlertCircle size={22} className="text-red-400" />
                            </div>
                            <p className="text-sm font-semibold text-gray-600 dark:text-gray-400 text-center">
                                {errorAcceso === 'no_admin'
                                    ? 'Solo la administradora puede ver esta sección'
                                    : 'Tu sesión expiró. Por favor vuelve a iniciar sesión.'}
                            </p>
                        </div>
                    )}

                    {/* ── Grid de tarjetas ───────────────────────── */}
                    {!errorAcceso && (
                        <>
                            {/* Skeleton */}
                            {mostrarSkeleton && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                    {[...Array(6)].map((_, i) => <SkeletonCard key={i} />)}
                                </div>
                            )}

                            {/* Vacío */}
                            {!mostrarSkeleton && vehiculos.length === 0 && (
                                <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-100 dark:border-neutral-800 flex flex-col items-center justify-center py-16 px-4 gap-3">
                                    <div className="w-14 h-14 rounded-2xl bg-gray-50 dark:bg-neutral-800/60 border border-gray-100 dark:border-neutral-800 flex items-center justify-center">
                                        <ShieldCheck size={26} strokeWidth={1.5} className="text-gray-200 dark:text-gray-700" />
                                    </div>
                                    <div className="text-center">
                                        <p className="text-sm font-semibold text-gray-400 dark:text-gray-500">Sin movimientos este día</p>
                                        <p className="text-xs text-gray-300 dark:text-gray-600 mt-1">No se registraron accesos QR en la fecha seleccionada</p>
                                    </div>
                                </div>
                            )}

                            {/* Tarjetas */}
                            {!mostrarSkeleton && vehiculos.length > 0 && (
                                <>
                                    {/* Cabecera con conteo */}
                                    <div className="flex items-center justify-between px-0.5">
                                        <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                                            {vehiculos.length} vehículo{vehiculos.length !== 1 ? 's' : ''} · {fmtFechaLarga(fecha)}
                                        </p>
                                        {/* Leyenda relación */}
                                        <div className="hidden sm:flex items-center gap-3">
                                            <span className="flex items-center gap-1 text-[10px] text-indigo-500 font-semibold">
                                                <span className="w-2 h-2 rounded-full bg-indigo-400 inline-block" />Propietario
                                            </span>
                                            <span className="flex items-center gap-1 text-[10px] text-amber-500 font-semibold">
                                                <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />Arrendatario
                                            </span>
                                            <span className="flex items-center gap-1 text-[10px] text-sky-500 font-semibold">
                                                <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />Visitante QR
                                            </span>
                                        </div>
                                    </div>

                                    {/* Grid responsivo */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                        {vehiculos.map((v, i) => (
                                            <TarjetaVehiculo key={`${v.placa}-${i}`} v={v} />
                                        ))}
                                    </div>
                                </>
                            )}
                        </>
                    )}

                </main>
            </div>
        </div>
    )
}