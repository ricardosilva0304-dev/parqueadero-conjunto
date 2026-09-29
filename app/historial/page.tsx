'use client'

import { useState, useEffect, useTransition, useRef, useCallback } from 'react'
import { TopBar } from '@/components/top-bar'
import { useReactToPrint } from 'react-to-print'
import ThermalPrintButton from '@/components/thermal-print-button'
import { getHistorial, type FiltrosHistorial } from './actions'
import { hoyCol, fmtHoraCol, fmtFechaTextoCol, fmtFechaCol, primerDiaMesCol } from '@/lib/utils'
import { Sidebar } from '@/components/sidebar'
import { ReciboPrint } from '@/components/recibo-print'
import {
    History, Search, Clock, CheckCircle2,
    AlertCircle, X, Car, Bike, Receipt, Filter,
    ChevronDown, ChevronUp, CalendarDays, Building2
} from 'lucide-react'

// ── Helpers ───────────────────────────────────────────────────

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

/** Retorna YYYY-MM-DD de un ISO string en hora Colombia */
function fechaColDeISO(iso: string): string {
    return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}

/** Genera array de fechas YYYY-MM-DD desde el primer día del mes hasta hoy (Colombia) */
function diasDelMesActual(): string[] {
    const hoy = hoyCol()
    const primero = primerDiaMesCol()
    const dias: string[] = []
    const d = new Date(primero + 'T12:00:00-05:00')
    const fin = new Date(hoy + 'T12:00:00-05:00')
    while (d <= fin) {
        dias.push(d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }))
        d.setDate(d.getDate() + 1)
    }
    return dias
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
            {/* Tarjeta minimalista */}
            <div className={`
                rounded-2xl border transition-all duration-200 hover:border-[#ffcf7a] hover:shadow-[0_16px_32px_-24px_rgba(28,22,48,0.4)]
                ${pagado ? 'bg-white border-[#e8e3f2]' : 'bg-amber-50/50 border-amber-100'}
            `}>
                <div className="p-4">
                    {/* Fila 1: Placa + valor/estado */}
                    <div className="flex items-start justify-between gap-2 mb-3">
                        <div>
                            <p className="font-black text-[#1c1630] tracking-widest text-xl leading-none font-mono">
                                {r.placa?.toUpperCase() || '—'}
                            </p>
                            <div className="flex items-center gap-1.5 mt-2">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#f4f1f9] text-[#5b4a8a] text-[11px] font-bold">
                                    {esCarro ? <Car size={10} /> : <Bike size={10} />}
                                    {esCarro ? 'Carro' : 'Moto'}
                                </span>
                                <span className="text-[11px] text-[#c3bbd9] font-mono">#{r.numero_recibo}</span>
                            </div>
                        </div>
                        <div className="text-right shrink-0">
                            <p className={`text-lg font-black leading-none ${tieneValor ? 'text-[#1c1630]' : 'text-[#c3bbd9]'}`}>
                                {tieneValor ? fmtPesos(r.valor_cobrado) : 'Gratis'}
                            </p>
                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold mt-1.5
                                ${pagado ? 'text-emerald-600' : 'text-amber-600'}`}>
                                {pagado
                                    ? <><CheckCircle2 size={10} />Pagado</>
                                    : <><AlertCircle size={10} />Pendiente</>}
                            </span>
                        </div>
                    </div>

                    {/* Separador estilo boleto */}
                    <div className="relative border-t border-dashed border-[#ddd5ee] mb-3">
                        <div className={`absolute -left-4 -top-[9px] w-4 h-4 rounded-full border border-[#eee9f6] ${pagado ? 'bg-white' : 'bg-amber-50'}`} />
                        <div className={`absolute -right-4 -top-[9px] w-4 h-4 rounded-full border border-[#eee9f6] ${pagado ? 'bg-white' : 'bg-amber-50'}`} />
                    </div>

                    {/* Visita a */}
                    <div className="flex items-center gap-1.5 mb-2.5 px-2.5 py-1.5 rounded-lg bg-[#faf8fd]">
                        <Building2 size={11} className="text-[#8a80a6] shrink-0" />
                        <p className="text-xs font-bold text-[#5b4a8a] truncate">{r.visita_a || '—'}</p>
                    </div>

                    {/* Fila 2: Entrada → Salida en línea */}
                    <div className="flex items-center gap-3 mb-2.5">
                        <div className="flex-1">
                            <p className="text-[10px] text-[#8a80a6] font-bold uppercase tracking-wider mb-0.5">Entrada</p>
                            <p className="text-sm font-bold text-[#1c1630]">{fmtHora(r.fecha_entrada)}</p>
                        </div>
                        <div className="text-[#d3cbe6] text-base">→</div>
                        <div className="flex-1 text-right">
                            <p className="text-[10px] text-[#8a80a6] font-bold uppercase tracking-wider mb-0.5">Salida</p>
                            <p className="text-sm font-bold text-[#1c1630]">{fmtHora(r.fecha_salida)}</p>
                        </div>
                    </div>

                    {/* Fila 3: Duración */}
                    <div className="flex items-center gap-1 text-[11px] text-[#8a80a6] mb-2.5">
                        <Clock size={10} />
                        {duracion(r.fecha_entrada, r.fecha_salida)}
                    </div>

                    {/* Fila 4: Vigilante entrada / salida */}
                    <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-[#eee9f6]">
                        <div className="min-w-0">
                            <p className="text-[10px] text-[#8a80a6] font-bold uppercase tracking-wider mb-0.5">Vig. entrada</p>
                            <p className="text-xs font-bold text-[#5b4a8a] truncate">{nomVigEntrada(r)}</p>
                        </div>
                        <div className="min-w-0 text-right">
                            <p className="text-[10px] text-[#8a80a6] font-bold uppercase tracking-wider mb-0.5">Vig. salida</p>
                            <p className="text-xs font-bold text-[#5b4a8a] truncate">{nomVigSalida(r)}</p>
                        </div>
                    </div>

                    {/* Motivo pendiente */}
                    {r.motivo_pendiente && (
                        <div className="flex items-start gap-1.5 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2 mt-3">
                            <AlertCircle size={11} className="text-amber-500 mt-0.5 shrink-0" />
                            <p className="text-xs text-amber-700 leading-tight">{r.motivo_pendiente}</p>
                        </div>
                    )}

                    {/* Botón reimprimir */}
                    {tieneValor && (
                        <button
                            onClick={() => setModalAbierto(true)}
                            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl mt-3
                                border border-[#eee9f6] text-xs font-bold text-[#8a80a6]
                                hover:bg-[#faf8fd] hover:border-[#ffcf7a] hover:text-[#c2600a]
                                active:scale-[0.98] transition-all"
                        >
                            <Receipt size={12} />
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
                        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-white/10 bg-[#161027]">
                            <div>
                                <h2 className="font-black text-white text-base">Reimprimir recibo</h2>
                                <p className="text-xs text-white/50 mt-0.5">
                                    {r.placa} · #{r.numero_recibo} · {fmtPesos(r.valor_cobrado)}
                                </p>
                            </div>
                            <button onClick={() => setModalAbierto(false)}
                                className="p-2 text-white/50 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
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

// ── Bloque de un día ─────────────────────────────────────────
function BloqueDia({ fecha, registros, esHoy }: { fecha: string; registros: Registro[]; esHoy: boolean }) {
    const [expandido, setExpandido] = useState(esHoy)

    // Solo cuenta lo ya pagado: mientras un registro esté "pendiente" esa
    // plata no ha entrado y no debe sumar en el total de este día.
    const totalCobrado = registros.reduce((s, r) => s + (r.estado_pago === 'pendiente' ? 0 : (r.valor_cobrado || 0)), 0)
    const countPagado = registros.filter(r => r.estado_pago !== 'pendiente').length
    const countPendiente = registros.filter(r => r.estado_pago === 'pendiente').length
    const countCarros = registros.filter(r => r.tipo_vehiculo?.toLowerCase() === 'carro').length
    const countMotos = registros.filter(r => r.tipo_vehiculo?.toLowerCase() === 'moto').length

    const tituloFecha = fmtFechaTextoCol(fecha, { weekday: 'long', day: 'numeric', month: 'long' })
    const fechaCorta = fmtFechaCol(fecha + 'T12:00:00', { day: '2-digit', month: '2-digit', year: 'numeric' })

    return (
        <div className={`rounded-2xl border overflow-hidden transition-all ${esHoy ? 'border-[#ffb020]/50 shadow-[0_18px_36px_-26px_rgba(255,122,47,0.4)]' : 'border-[#e8e3f2]'}`}>
            {/* Cabecera del día — siempre visible */}
            <button
                onClick={() => setExpandido(e => !e)}
                className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors
                    ${esHoy ? 'bg-[#161027]' : 'bg-white hover:bg-[#faf8fd]'}`}
            >
                {/* Icono fecha */}
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0
                    ${esHoy ? 'bg-gradient-to-br from-[#ffb020] to-[#ff7a2f]' : 'bg-[#f4f1f9]'}`}>
                    <CalendarDays size={15} className={esHoy ? 'text-[#2a1600]' : 'text-[#8a80a6]'} />
                </div>

                {/* Título y fecha */}
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-sm font-bold capitalize ${esHoy ? 'text-white' : 'text-[#1c1630]'}`}>
                            {tituloFecha}
                        </span>
                        {esHoy && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-[10px] font-black uppercase tracking-wider">
                                Hoy
                            </span>
                        )}
                    </div>
                    <p className={`text-[11px] mt-0.5 ${esHoy ? 'text-white/50' : 'text-[#8a80a6]'}`}>
                        {fechaCorta} · {registros.length} registro{registros.length !== 1 ? 's' : ''}
                    </p>
                </div>

                {/* Mini métricas resumidas */}
                {registros.length > 0 && (
                    <div className="hidden sm:flex items-center gap-3 shrink-0">
                        <span className={`text-sm font-black ${esHoy ? 'text-white' : 'text-[#1c1630]'}`}>
                            {fmtPesos(totalCobrado)}
                        </span>
                        {countPendiente > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                                <AlertCircle size={9} />{countPendiente} pend.
                            </span>
                        )}
                        <div className={`flex items-center gap-1.5 text-[11px] font-bold ${esHoy ? 'text-white/60' : 'text-[#8a80a6]'}`}>
                            <span className="flex items-center gap-0.5"><Car size={10} />{countCarros}</span>
                            <span className="flex items-center gap-0.5"><Bike size={10} />{countMotos}</span>
                        </div>
                    </div>
                )}

                {/* Chevron */}
                <div className={`shrink-0 ${esHoy ? 'text-white/50' : 'text-[#c3bbd9]'}`}>
                    {expandido ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </div>
            </button>

            {/* Contenido expandible */}
            {expandido && (
                <div className="bg-[#faf8fd]/70 border-t border-[#eee9f6]">
                    {registros.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-10 px-4">
                            <div className="w-10 h-10 rounded-xl bg-[#f4f1f9] flex items-center justify-center mb-3">
                                <History size={18} strokeWidth={1.5} className="text-[#d3cbe6]" />
                            </div>
                            <p className="text-xs text-[#8a80a6] font-semibold">Sin registros este día</p>
                        </div>
                    ) : (
                        <div className="p-3 sm:p-4 space-y-4">
                            {/* Métricas del día */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                <div className="bg-white rounded-xl border border-[#e8e3f2] p-3">
                                    <p className="text-[10px] text-[#8a80a6] font-semibold">Total cobrado</p>
                                    <p className="text-base font-black text-[#1c1630] mt-0.5 leading-none">{fmtPesos(totalCobrado)}</p>
                                </div>
                                <div className="bg-white rounded-xl border border-[#e8e3f2] p-3">
                                    <p className="text-[10px] text-[#8a80a6] font-semibold">Registros</p>
                                    <p className="text-base font-black text-[#1c1630] mt-0.5 leading-none tabular-nums">{registros.length}</p>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className="text-[10px] text-[#c2600a] font-bold flex items-center gap-0.5"><Car size={9} />{countCarros}</span>
                                        <span className="text-[10px] text-fuchsia-500 font-bold flex items-center gap-0.5"><Bike size={9} />{countMotos}</span>
                                    </div>
                                </div>
                                <div className="bg-emerald-50 rounded-xl border border-emerald-100 p-3">
                                    <p className="text-[10px] text-emerald-600 font-semibold">Pagados</p>
                                    <p className="text-base font-black text-emerald-700 mt-0.5 leading-none tabular-nums">{countPagado}</p>
                                </div>
                                <div className={`rounded-xl border p-3 ${countPendiente > 0 ? 'bg-amber-50 border-amber-100' : 'bg-white border-[#e8e3f2]'}`}>
                                    <p className={`text-[10px] font-semibold ${countPendiente > 0 ? 'text-amber-600' : 'text-[#8a80a6]'}`}>Pendientes</p>
                                    <p className={`text-base font-black mt-0.5 leading-none tabular-nums ${countPendiente > 0 ? 'text-amber-700' : 'text-[#c3bbd9]'}`}>{countPendiente}</p>
                                </div>
                            </div>

                            {/* Tarjetas */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {registros.map(r => (
                                    <TarjetaRegistro key={r.id} r={r} />
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

// ══════════════════════════════════════════════════════════════
export default function HistorialPage() {
    const [registros, setRegistros] = useState<Registro[]>([])
    const [isPending, startTransition] = useTransition()
    const [cargado, setCargado] = useState(false)

    const [placa, setPlaca] = useState('')
    const [buscandoPorPlaca, setBuscandoPorPlaca] = useState(false)

    const dias = diasDelMesActual()
    const hoy = hoyCol()

    const cargarMes = useCallback((placaFiltro = '') => {
        const filtros: FiltrosHistorial = {
            desde: dias[0],               // primer día del mes
            hasta: dias[dias.length - 1], // hoy
            placa: placaFiltro || undefined,
            tipo_vehiculo: 'todos',
            estado_pago: 'todos',
            vigilante_id: 'todos',
            sinPaginar: true,
        }
        startTransition(async () => {
            const data = await getHistorial(filtros)
            setRegistros(data.registros as Registro[])
            setCargado(true)
        })
    }, [dias[0]])

    useEffect(() => { cargarMes() }, [])

    // Auto-refresh al cambiar de día (a medianoche Colombia)
    useEffect(() => {
        const ahora = new Date()
        const mañana = new Date(ahora)
        mañana.setDate(mañana.getDate() + 1)
        mañana.setHours(0, 1, 0, 0) // 00:01 AM
        const msHastaMañana = mañana.getTime() - ahora.getTime()

        const timer = setTimeout(() => {
            cargarMes(placa.trim())
        }, msHastaMañana)

        return () => clearTimeout(timer)
    }, [cargarMes, placa])

    const handleBuscar = () => {
        setBuscandoPorPlaca(!!placa.trim())
        cargarMes(placa.trim())
    }

    const handleLimpiar = () => {
        setPlaca('')
        setBuscandoPorPlaca(false)
        cargarMes('')
    }

    // Agrupar registros por día (fecha_salida en Colombia)
    const registrosPorDia: Record<string, Registro[]> = {}
    for (const d of dias) registrosPorDia[d] = []
    for (const r of registros) {
        const dia = fechaColDeISO(r.fecha_salida)
        if (registrosPorDia[dia]) registrosPorDia[dia].push(r)
    }

    // Totales del mes — igual que arriba, se excluyen los pendientes.
    const totalMes = registros.reduce((s, r) => s + (r.estado_pago === 'pendiente' ? 0 : (r.valor_cobrado || 0)), 0)
    const totalRegistros = registros.length

    return (
        <div className="min-h-dvh bg-[#f4f1f9]">
            <Sidebar />
            <div className="flex flex-col min-h-dvh lg:ml-64">
                <TopBar titulo="Historial" />
                <main className="p-3 sm:p-5 lg:p-8 pb-24 lg:pb-8 space-y-4 fade-in">

                    {/* ── Header ─────────────────────────────────────── */}
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-[#1c1630] flex items-center gap-2.5">
                                <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0 shadow-[0_10px_20px_-10px_rgba(255,122,47,0.95)]">
                                    <History size={20} className="text-[#2a1600]" strokeWidth={2.4} />
                                </span>
                                Historial — mes actual
                            </h1>
                            <p className="text-xs sm:text-sm text-[#8a80a6] mt-1 ml-[3.5rem] capitalize">
                                {fmtFechaTextoCol(dias[0], { day: 'numeric', month: 'long' })} → {fmtFechaTextoCol(hoy, { weekday: 'long', day: 'numeric', month: 'long' })}
                            </p>
                        </div>
                    </div>

                    {/* ── Resumen de la semana ──────────────────────── */}
                    <div className="grid grid-cols-2 gap-2 sm:gap-3">
                        <div className="bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] border border-[#ffb020]/40 rounded-2xl p-3.5 sm:p-5 shadow-[0_14px_28px_-18px_rgba(255,122,47,0.9)]">
                            {/* Móvil: ícono + etiqueta arriba, monto abajo a todo el ancho */}
                            <div className="flex sm:hidden items-center gap-2 mb-2">
                                <div className="w-7 h-7 rounded-lg bg-white/30 flex items-center justify-center shrink-0">
                                    <Receipt size={14} className="text-[#2a1600]" />
                                </div>
                                <p className="text-[11px] text-[#2a1600]/70 font-medium">Total del mes</p>
                            </div>
                            <p className="sm:hidden text-lg font-black text-[#2a1600] leading-tight break-words tabular-nums">
                                {fmtPesos(totalMes)}
                            </p>
                            {/* Escritorio: ícono a la izquierda, etiqueta + monto a la derecha */}
                            <div className="hidden sm:flex items-center gap-4">
                                <div className="w-10 h-10 rounded-xl bg-white/30 flex items-center justify-center shrink-0">
                                    <Receipt size={18} className="text-[#2a1600]" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-xs text-[#2a1600]/70 font-medium">Total del mes</p>
                                    <p className="text-2xl font-black text-[#2a1600] leading-none mt-0.5 truncate">
                                        {fmtPesos(totalMes)}
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e8e3f2] p-3.5 sm:p-5">
                            {/* Móvil */}
                            <div className="flex sm:hidden items-center gap-2 mb-2">
                                <div className="w-7 h-7 rounded-lg bg-[#f4f1f9] flex items-center justify-center shrink-0">
                                    <CalendarDays size={14} className="text-[#8a80a6]" />
                                </div>
                                <p className="text-[11px] text-[#8a80a6] font-semibold">Registros del mes</p>
                            </div>
                            <p className="sm:hidden text-lg font-black text-[#1c1630] leading-tight tabular-nums">
                                {totalRegistros}
                            </p>
                            {/* Escritorio */}
                            <div className="hidden sm:flex items-center gap-4">
                                <div className="w-10 h-10 rounded-xl bg-[#f4f1f9] flex items-center justify-center shrink-0">
                                    <CalendarDays size={18} className="text-[#8a80a6]" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-xs text-[#8a80a6] font-semibold">Registros del mes</p>
                                    <p className="text-2xl font-black text-[#1c1630] leading-none mt-0.5 tabular-nums">
                                        {totalRegistros}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── Barra de búsqueda por placa ───────────────── */}
                    <div className="bg-white rounded-2xl border border-[#e8e3f2] shadow-[0_18px_36px_-28px_rgba(28,22,48,0.3)] p-3 sm:p-4">
                        <div className="flex gap-2 items-center">
                            <div className="relative flex-1 sm:max-w-xs">
                                <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#b3aac8]" />
                                <input
                                    value={placa}
                                    onChange={e => setPlaca(e.target.value.toUpperCase())}
                                    onKeyDown={e => e.key === 'Enter' && handleBuscar()}
                                    placeholder="Buscar placa en el mes…"
                                    className="w-full pl-9 pr-4 py-2.5 text-sm rounded-xl border border-[#e8e3f2]
                                        focus:outline-none focus:border-[#ffb020] focus:ring-2 focus:ring-[#ffb020]/25 bg-[#faf8fd] text-[#1c1630]
                                        uppercase placeholder:normal-case placeholder:text-[#b3aac8] transition-all"
                                />
                                {placa && (
                                    <button onClick={handleLimpiar}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#b3aac8] hover:text-[#5b4a8a] transition-colors">
                                        <X size={14} />
                                    </button>
                                )}
                            </div>
                            <button
                                onClick={handleBuscar}
                                disabled={isPending}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600]
                                    text-sm font-black hover:brightness-105 active:scale-[0.97]
                                    transition-all disabled:opacity-50 shadow-[0_10px_20px_-10px_rgba(255,122,47,0.85)] shrink-0"
                            >
                                <Search size={14} />
                                <span className="hidden sm:inline">Buscar</span>
                            </button>
                            {buscandoPorPlaca && (
                                <button onClick={handleLimpiar}
                                    className="px-3 py-2.5 rounded-xl border border-[#e8e3f2] text-sm text-[#5b4a8a]
                                        hover:bg-[#faf8fd] transition-colors flex items-center gap-1.5 shrink-0">
                                    <X size={13} />
                                    <span className="hidden sm:inline">Limpiar</span>
                                </button>
                            )}
                        </div>
                        {buscandoPorPlaca && (
                            <p className="text-xs text-[#8a80a6] mt-2 ml-1">
                                Mostrando resultados para <span className="font-bold text-[#5b4a8a] tracking-wider">{placa}</span> en el mes actual
                            </p>
                        )}
                    </div>

                    {/* ── Estado: cargando ───────────────────────────── */}
                    {isPending && (
                        <div className="space-y-3">
                            {[1, 2, 3].map(i => (
                                <div key={i} className="bg-white rounded-2xl border border-[#e8e3f2] p-4 h-16 animate-pulse">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 bg-[#f0ecf8] rounded-xl" />
                                        <div className="flex-1">
                                            <div className="h-3.5 w-32 bg-[#f0ecf8] rounded mb-2" />
                                            <div className="h-2.5 w-20 bg-[#f0ecf8] rounded" />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* ── Bloques por día ────────────────────────────── */}
                    {!isPending && cargado && (
                        <div className="space-y-3">
                            {/* Mostramos del más reciente al más antiguo */}
                            {[...dias].reverse().map(dia => (
                                <BloqueDia
                                    key={dia}
                                    fecha={dia}
                                    registros={registrosPorDia[dia] || []}
                                    esHoy={dia === hoy}
                                />
                            ))}
                        </div>
                    )}

                </main>
            </div>
        </div>
    )
}