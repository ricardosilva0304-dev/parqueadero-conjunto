'use client'

import { useState, useEffect, useTransition, useRef, useCallback } from 'react'
import { useReactToPrint } from 'react-to-print'
import ThermalPrintButton from '@/components/thermal-print-button'
import { getHistorial, type FiltrosHistorial } from './actions'
import { hoyCol, fmtHoraCol, fmtFechaTextoCol, fmtFechaCol, primerDiaMesCol } from '@/lib/utils'
import { Sidebar } from '@/components/sidebar'
import { ReciboPrint } from '@/components/recibo-print'
import {
    History, Search, Clock, CheckCircle2, AlertCircle, X, Car, Bike, Zap, Receipt,
    ChevronDown, CalendarDays, Building2, ShieldCheck, Hash,
} from 'lucide-react'

// ── Helpers ───────────────────────────────────────────────────

function fmtPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
/** $1,2 M · $120 mil — para las casillas del calendario */
function fmtCompacto(n: number) {
    if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} M`
    if (n >= 1_000) return `$${Math.round(n / 1_000)} mil`
    return `$${n}`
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

// Métricas de un conjunto de registros (los pendientes no suman al recaudo: esa plata no ha entrado)
function metricas(regs: Registro[]) {
    const pendientes = regs.filter(r => r.estado_pago === 'pendiente')
    return {
        total: regs.reduce((s, r) => s + (r.estado_pago === 'pendiente' ? 0 : (r.valor_cobrado || 0)), 0),
        cuantos: regs.length,
        pagados: regs.length - pendientes.length,
        pendientes: pendientes.length,
        porCobrar: pendientes.reduce((s, r) => s + (r.valor_cobrado || 0), 0),
        carros: regs.filter(r => r.tipo_vehiculo?.toLowerCase() === 'carro').length,
        motos: regs.filter(r => r.tipo_vehiculo?.toLowerCase() === 'moto').length,
    }
}

const DIAS_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

// ── Placa: solo las letras con el ícono del tipo ───────────────
function PlacaReg({ placa, tipo }: { placa: string; tipo: string }) {
    const electrica = placa?.toUpperCase() === 'ELECTRICA'
    const esCarro = tipo?.toLowerCase() === 'carro'
    const Icono = electrica ? Zap : esCarro ? Car : Bike
    const etiqueta = electrica ? 'Eléctrica' : esCarro ? 'Carro' : 'Moto'
    return (
        <span className="inline-flex items-center gap-3 min-w-0 max-w-full">
            <span className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center
                ${esCarro || electrica ? 'bg-tint-amber text-ember' : 'bg-fuchsia-50 text-fuchsia-600 dark:text-fuchsia-300'}`}>
                <Icono size={21} strokeWidth={2.2} aria-hidden />
            </span>
            <span className="min-w-0 text-left">
                <span className={`block font-black text-ink leading-none truncate tracking-[0.08em] ${electrica ? 'text-base' : 'text-lg'}`}>
                    {electrica ? 'ELÉCTRICA' : (placa?.toUpperCase() || '—')}
                </span>
                <span className="block mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">{etiqueta}</span>
            </span>
        </span>
    )
}

// ── Fila de un registro (se expande para ver el detalle) ───────
function FilaRegistro({ r, mostrarFecha }: { r: Registro; mostrarFecha: boolean }) {
    const [abierto, setAbierto] = useState(false)
    const [modalAbierto, setModalAbierto] = useState(false)
    const fallbackRef = useRef<HTMLDivElement>(null)
    const handleFallbackPrint = useReactToPrint({
        contentRef: fallbackRef,
        documentTitle: `Recibo_${r.placa}_${r.numero_recibo}`,
    })

    const pagado = r.estado_pago !== 'pendiente'
    const tieneValor = (r.valor_cobrado || 0) > 0
    const fechaCorta = mostrarFecha ? fmtFechaTextoCol(fechaColDeISO(r.fecha_salida), { day: 'numeric', month: 'short' }) : ''

    return (
        <>
            <div className={!pagado ? 'bg-amber-50/60' : ''}>
                <button
                    type="button"
                    onClick={() => setAbierto(a => !a)}
                    aria-expanded={abierto}
                    className="w-full grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 px-4 py-3.5 text-left outline-none transition-colors
                        lg:grid-cols-[12rem_minmax(0,1fr)_9rem_1.5rem] lg:gap-x-4
                        hover:bg-surface-2 focus-visible:bg-surface-2"
                >
                    <div className="col-start-1 row-start-1 min-w-0 lg:col-start-auto lg:row-start-auto">
                        <PlacaReg placa={r.placa} tipo={r.tipo_vehiculo} />
                    </div>

                    <div className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:row-start-auto">
                        <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink min-w-0">
                            <Building2 size={13} className="text-muted-ink shrink-0" aria-hidden />
                            <span className="truncate">{r.visita_a || 'Sin destino'}</span>
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-muted-ink min-w-0">
                            <Clock size={11} className="shrink-0" aria-hidden />
                            <span className="truncate tabular-nums">
                                {fechaCorta && <>{fechaCorta} · </>}{fmtHora(r.fecha_entrada)} → {fmtHora(r.fecha_salida)} · {duracion(r.fecha_entrada, r.fecha_salida)}
                            </span>
                        </p>
                    </div>

                    <div className="col-start-2 row-start-1 text-right lg:col-start-auto lg:row-start-auto">
                        <p className={`text-lg font-black leading-none tabular-nums ${tieneValor ? 'text-ink' : 'text-fainter'}`}>
                            {tieneValor ? fmtPesos(r.valor_cobrado) : 'Gratis'}
                        </p>
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold mt-1.5
                            ${pagado ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                            {pagado ? <><CheckCircle2 size={11} />Pagado</> : <><AlertCircle size={11} />Pendiente</>}
                        </span>
                    </div>

                    <ChevronDown size={16} aria-hidden
                        className={`hidden lg:block text-fainter transition-transform ${abierto ? 'rotate-180' : ''}`} />
                </button>

                {abierto && (
                    <div className="px-4 pb-4 -mt-1 acc-rise">
                        <div className="rounded-2xl border border-line-soft bg-surface-2 p-3.5 space-y-3">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {[
                                    { l: 'Entrada', v: fmtHora(r.fecha_entrada), i: Clock },
                                    { l: 'Salida', v: fmtHora(r.fecha_salida), i: Clock },
                                    { l: 'Vig. entrada', v: nomVigEntrada(r), i: ShieldCheck },
                                    { l: 'Vig. salida', v: nomVigSalida(r), i: ShieldCheck },
                                ].map(({ l, v, i: Icono }) => (
                                    <div key={l} className="min-w-0">
                                        <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-ink"><Icono size={10} aria-hidden />{l}</p>
                                        <p className="mt-1 text-sm font-bold text-ink truncate tabular-nums">{v}</p>
                                    </div>
                                ))}
                            </div>
                            <p className="flex items-center gap-1 text-[11px] font-semibold text-muted-ink">
                                <Hash size={11} aria-hidden /> Recibo {r.numero_recibo}
                            </p>

                            {r.motivo_pendiente && (
                                <div className="flex items-start gap-1.5 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
                                    <AlertCircle size={12} className="text-amber-500 mt-0.5 shrink-0" />
                                    <p className="text-xs text-amber-700 dark:text-amber-300 leading-snug">{r.motivo_pendiente}</p>
                                </div>
                            )}

                            {tieneValor && (
                                <button
                                    onClick={() => setModalAbierto(true)}
                                    className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl
                                        border border-line bg-surface text-xs font-bold text-ink-2
                                        hover:bg-surface-3 hover:text-ember active:scale-[0.98] transition-all"
                                >
                                    <Receipt size={13} /> Reimprimir recibo
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Modal de impresión */}
            {modalAbierto && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setModalAbierto(false)} />
                    <div className="relative w-full sm:max-w-sm bg-surface sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
                        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-white/10 bg-header">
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

// ── Tarjeta de resumen: todas iguales (mismo estilo y altura) ──
function Tile({ etiqueta, valor, sub, icono: Icono }: { etiqueta: string; valor: string; sub: string; icono: any }) {
    return (
        <div className="flex flex-col h-full min-h-[7rem] min-w-0 rounded-2xl border border-line bg-surface p-3.5 sm:p-4 text-ink">
            <div className="flex items-start justify-between gap-2 h-7">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink truncate pt-1.5">{etiqueta}</p>
                <span className="w-7 h-7 rounded-lg bg-surface-3 text-ink-2 flex items-center justify-center shrink-0"><Icono size={14} aria-hidden /></span>
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-black tabular-nums leading-none truncate">{valor}</p>
            <p className="mt-auto pt-2 text-[11px] font-semibold text-muted-ink truncate" title={sub}>{sub}</p>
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

    // Día elegido en el calendario y modo de la lista: 'dia' (un día) o 'mes' (todo el mes / resultados de placa)
    const [diaSel, setDiaSel] = useState(hoy)
    const [modo, setModo] = useState<'dia' | 'mes'>('dia')
    const panelRef = useRef<HTMLElement>(null)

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
        const hay = !!placa.trim()
        setBuscandoPorPlaca(hay)
        setModo(hay ? 'mes' : 'dia')
        if (!hay) setDiaSel(hoy)
        cargarMes(placa.trim())
    }

    const handleLimpiar = () => {
        setPlaca('')
        setBuscandoPorPlaca(false)
        setModo('dia')
        setDiaSel(hoy)
        cargarMes('')
    }

    const elegirDia = (d: string) => {
        setDiaSel(d)
        setModo('dia')
        // En pantallas angostas el detalle queda debajo del calendario: lo traemos a la vista
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
        }
    }

    // Agrupar registros por día (fecha_salida en Colombia)
    const registrosPorDia: Record<string, Registro[]> = {}
    for (const d of dias) registrosPorDia[d] = []
    for (const r of registros) {
        const dia = fechaColDeISO(r.fecha_salida)
        if (registrosPorDia[dia]) registrosPorDia[dia].push(r)
    }

    // ── Totales del mes ──
    const mes = metricas(registros)
    const promedioDia = dias.length > 0 ? Math.round(mes.total / dias.length) : 0

    // ── Calendario ──
    const [anio, numMes] = dias[0].split('-').map(Number)
    const primerDiaSemana = (new Date(Date.UTC(anio, numMes - 1, 1)).getUTCDay() + 6) % 7 // lunes = 0
    const diasEnMes = new Date(Date.UTC(anio, numMes, 0)).getUTCDate()
    const celdas: (string | null)[] = [
        ...Array(primerDiaSemana).fill(null),
        ...Array.from({ length: diasEnMes }, (_, i) => `${anio}-${String(numMes).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`),
    ]
    const maxRecaudoDia = Math.max(0, ...dias.map(d => metricas(registrosPorDia[d] || []).total))
    const nivelCalor = (total: number) => (total <= 0 || maxRecaudoDia <= 0) ? 0 : Math.min(4, Math.max(1, Math.ceil((total / maxRecaudoDia) * 4)))
    const CLASE_CALOR = [
        'bg-surface-2 text-ink-2',
        'bg-brand/10 text-ink',
        'bg-brand/25 text-ink',
        'bg-brand/45 text-ink',
        'bg-brand text-brand-ink',
    ]

    // ── Lista del panel de detalle ──
    const lista = modo === 'mes' ? registros : (registrosPorDia[diaSel] || [])
    const m = metricas(lista)
    const esHoySel = modo === 'dia' && diaSel === hoy
    const tituloPanel = modo === 'mes'
        ? (buscandoPorPlaca ? `Resultados de ${placa}` : 'Todo el mes')
        : fmtFechaTextoCol(diaSel, { weekday: 'long', day: 'numeric', month: 'long' })
    const subPanel = modo === 'mes'
        ? 'Todo el mes actual'
        : fmtFechaCol(diaSel + 'T12:00:00', { day: '2-digit', month: '2-digit', year: 'numeric' })

    return (
        <div className="min-h-dvh bg-app">
            <Sidebar />
            <div className="ml-[var(--rail-w)] pt-[var(--topbar-h)]">
                <main className="w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-4 sm:space-y-5 fade-in">

                    {/* ══ ENCABEZADO + BÚSQUEDA ══ */}
                    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="min-w-0">
                            <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-ember">
                                <History size={13} aria-hidden /> Salidas registradas
                            </p>
                            <h1 className="mt-1.5 text-2xl sm:text-3xl font-black text-ink tracking-tight leading-none">Historial</h1>
                            <p className="mt-2 text-sm text-muted-ink capitalize">
                                {fmtFechaTextoCol(dias[0], { month: 'long', year: 'numeric' })} · del {fmtFechaTextoCol(dias[0], { day: 'numeric' })} al {fmtFechaTextoCol(hoy, { day: 'numeric', month: 'long' })}
                            </p>
                        </div>

                        <div className="flex items-center gap-2 w-full lg:w-auto">
                            <div className="relative flex-1 lg:w-[22rem]">
                                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none" aria-hidden />
                                <input
                                    value={placa}
                                    onChange={e => setPlaca(e.target.value.toUpperCase())}
                                    onKeyDown={e => e.key === 'Enter' && handleBuscar()}
                                    placeholder="Buscar placa en el mes…"
                                    aria-label="Buscar placa en el mes"
                                    className="w-full pl-10 pr-10 py-3 text-sm rounded-2xl border border-line bg-surface text-ink uppercase
                                        focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/25
                                        placeholder:normal-case placeholder:text-faint transition-all"
                                />
                                {placa && (
                                    <button onClick={handleLimpiar} aria-label="Borrar búsqueda"
                                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted-ink hover:bg-surface-3">
                                        <X size={15} />
                                    </button>
                                )}
                            </div>
                            <button
                                onClick={handleBuscar}
                                disabled={isPending}
                                className="shrink-0 h-12 flex items-center justify-center gap-2 px-4 rounded-2xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink
                                    text-sm font-black hover:brightness-105 active:scale-[0.97] transition-all disabled:opacity-50
                                    shadow-[0_10px_20px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)]"
                            >
                                <Search size={15} />
                                <span className="hidden sm:inline">Buscar</span>
                            </button>
                        </div>
                    </header>

                    {/* ══ RESUMEN DEL MES ══ */}
                    <section aria-label="Resumen del mes" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                        <Tile etiqueta="Recaudo del mes" valor={fmtPesos(mes.total)} sub={`${mes.pagados} cobros pagados`} icono={Receipt} />
                        <Tile etiqueta="Registros" valor={String(mes.cuantos)} sub={`${mes.carros} carros · ${mes.motos} motos`} icono={CalendarDays} />
                        <Tile etiqueta="Pendientes" valor={String(mes.pendientes)} sub={mes.pendientes > 0 ? `${fmtPesos(mes.porCobrar)} por cobrar` : 'Todo al día'} icono={AlertCircle} />
                        <Tile etiqueta="Promedio diario" valor={fmtPesos(promedioDia)} sub="Recaudo por día del mes" icono={Clock} />
                    </section>

                    {/* ══ CALENDARIO + DETALLE ══ */}
                    <div className="flex flex-col lg:flex-row lg:items-start gap-4">

                        {/* Calendario del mes (mapa de calor del recaudo) */}
                        <section aria-label="Calendario del mes"
                            className={`lg:w-[24rem] xl:w-[26rem] lg:shrink-0 lg:sticky lg:top-4 rounded-2xl border border-line bg-surface
                                shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] overflow-hidden transition-opacity ${isPending ? 'opacity-60' : ''}`}>
                            <div className="px-4 py-3.5 bg-header flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-10 h-10 rounded-xl bg-white/10 text-white flex items-center justify-center shrink-0"><CalendarDays size={18} aria-hidden /></span>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/50 leading-none">Calendario</p>
                                        <p className="mt-1.5 text-lg font-black text-white leading-none capitalize truncate">
                                            {fmtFechaTextoCol(dias[0], { month: 'long', year: 'numeric' })}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="p-3 sm:p-4">
                                <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                                    {DIAS_SEMANA.map((d, i) => (
                                        <span key={i} className="text-center text-[10px] font-extrabold uppercase tracking-wider text-muted-ink">{d}</span>
                                    ))}
                                </div>
                                <div className="grid grid-cols-7 gap-1.5">
                                    {celdas.map((fecha, i) => {
                                        if (!fecha) return <span key={`v${i}`} aria-hidden />
                                        const dia = Number(fecha.slice(8))
                                        const futuro = !dias.includes(fecha)
                                        if (futuro) {
                                            return (
                                                <span key={fecha} aria-hidden
                                                    className="aspect-square rounded-xl flex items-start justify-start p-1.5 text-xs font-bold text-fainter/60">
                                                    {dia}
                                                </span>
                                            )
                                        }
                                        const regs = registrosPorDia[fecha] || []
                                        const md = metricas(regs)
                                        const nivel = nivelCalor(md.total)
                                        const activo = modo === 'dia' && diaSel === fecha
                                        const esHoy = fecha === hoy
                                        return (
                                            <button
                                                key={fecha}
                                                type="button"
                                                onClick={() => elegirDia(fecha)}
                                                aria-pressed={activo}
                                                aria-label={`${fmtFechaTextoCol(fecha, { weekday: 'long', day: 'numeric', month: 'long' })}: ${md.cuantos} registros, ${fmtPesos(md.total)}`}
                                                className={`relative aspect-square rounded-xl flex flex-col items-start justify-between p-1.5 text-left transition-all outline-none
                                                    focus-visible:ring-2 focus-visible:ring-brand active:scale-95
                                                    ${CLASE_CALOR[nivel]}
                                                    ${activo ? 'ring-2 ring-ink' : esHoy ? 'ring-2 ring-brand' : 'hover:ring-2 hover:ring-line'}`}
                                            >
                                                <span className="text-xs sm:text-sm font-black leading-none tabular-nums">{dia}</span>
                                                {md.pendientes > 0 && (
                                                    <span aria-hidden className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" />
                                                )}
                                                {md.cuantos > 0 && (
                                                    <span className="hidden sm:block max-w-full truncate text-[9px] font-bold leading-none opacity-80 tabular-nums">
                                                        {md.total > 0 ? fmtCompacto(md.total) : `${md.cuantos} reg.`}
                                                    </span>
                                                )}
                                            </button>
                                        )
                                    })}
                                </div>

                                {/* Leyenda */}
                                <div className="mt-3.5 flex items-center justify-between gap-3 text-[10px] font-semibold text-muted-ink">
                                    <span className="flex items-center gap-1.5">
                                        Menos
                                        {[0, 1, 2, 3, 4].map(n => <span key={n} className={`w-3.5 h-3.5 rounded ${CLASE_CALOR[n].split(' ')[0]} border border-line-soft`} />)}
                                        Más
                                    </span>
                                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" /> Con pendientes</span>
                                </div>
                            </div>
                        </section>

                        {/* Detalle del día / resultados */}
                        <section ref={panelRef} aria-label="Detalle" className="flex-1 min-w-0 scroll-mt-[calc(var(--topbar-h)+0.75rem)] rounded-2xl border border-line bg-surface shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] overflow-hidden">
                            <div className="px-4 py-3.5 bg-header flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <p className="text-base sm:text-lg font-black text-white leading-none capitalize truncate">{tituloPanel}</p>
                                        {esHoySel && (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-[10px] font-black uppercase tracking-wider">Hoy</span>
                                        )}
                                    </div>
                                    <p className="mt-1.5 text-[11px] text-white/50 leading-none">
                                        {subPanel} · {m.cuantos} registro{m.cuantos !== 1 ? 's' : ''}
                                    </p>
                                </div>
                                {modo === 'dia' && buscandoPorPlaca && (
                                    <button onClick={() => setModo('mes')}
                                        className="shrink-0 text-xs font-bold text-white/80 hover:text-white px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 transition-colors">
                                        Ver todo el mes
                                    </button>
                                )}
                                {modo === 'mes' && buscandoPorPlaca && (
                                    <button onClick={handleLimpiar}
                                        className="shrink-0 flex items-center gap-1.5 text-xs font-bold text-white/80 hover:text-white px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 transition-colors">
                                        <X size={12} /> Limpiar
                                    </button>
                                )}
                            </div>

                            {!cargado || isPending ? (
                                <div className="divide-y divide-line-soft" aria-busy="true">
                                    {[1, 2, 3, 4].map(i => (
                                        <div key={i} className="px-4 py-4 flex items-center gap-3 animate-pulse">
                                            <div className="w-11 h-11 rounded-xl bg-surface-3" />
                                            <div className="flex-1 space-y-2"><div className="h-3.5 w-28 bg-surface-3 rounded" /><div className="h-2.5 w-44 bg-surface-3 rounded" /></div>
                                            <div className="h-4 w-16 bg-surface-3 rounded" />
                                        </div>
                                    ))}
                                </div>
                            ) : lista.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-16 gap-3 px-4 text-center">
                                    <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center">
                                        <History size={26} strokeWidth={1.5} className="text-faint" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-muted-ink">{buscandoPorPlaca ? 'Sin resultados' : 'Sin registros este día'}</p>
                                        <p className="text-xs text-faint mt-0.5">
                                            {buscandoPorPlaca ? 'Esa placa no tiene salidas en el mes actual' : 'Elige otro día en el calendario'}
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {/* Resumen de la lista mostrada */}
                                    <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-line-soft border-b border-line-soft bg-surface-2">
                                        {[
                                            { l: 'Recaudo', v: fmtPesos(m.total), c: 'text-ink' },
                                            { l: 'Vehículos', v: `${m.carros} carros · ${m.motos} motos`, c: 'text-ink' },
                                            { l: 'Pagados', v: String(m.pagados), c: 'text-emerald-600 dark:text-emerald-400' },
                                            { l: 'Pendientes', v: String(m.pendientes), c: m.pendientes > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-fainter' },
                                        ].map(({ l, v, c }) => (
                                            <div key={l} className="px-4 py-3 min-w-0">
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-ink">{l}</p>
                                                <p className={`mt-1 text-sm font-black tabular-nums truncate ${c}`}>{v}</p>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="divide-y divide-line-soft">
                                        {lista.map(r => (
                                            <FilaRegistro key={r.id} r={r} mostrarFecha={modo === 'mes'} />
                                        ))}
                                    </div>
                                </>
                            )}
                        </section>
                    </div>

                </main>
            </div>
        </div>
    )
}
