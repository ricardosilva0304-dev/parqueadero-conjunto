'use client'

import { useState, useTransition, useEffect } from 'react'
import { getReporteData, getVigilantes, eliminarRegistro, type FiltrosReporte } from './actions'
import { hoyCol, fmtCol, fmtFechaTextoCol } from '@/lib/utils'
import { useConfig } from '@/lib/config-store'
import { Sidebar } from '@/components/sidebar'
import {
    TrendingUp, Search, Download, Clock, CheckCircle2, Car, Bike, Zap, X, Trash2, AlertTriangle,
    CalendarDays, ChevronDown, AlertCircle, Receipt, ShieldCheck, Building2, Hash, BarChart3,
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

// ── Fechas (YYYY-MM-DD, calculadas sin zonas horarias para no desfasar el día) ──
function sumarDias(ymd: string, n: number) {
    const [y, m, d] = ymd.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
function diasEntre(desde: string, hasta: string) {
    const out: string[] = []
    for (let d = desde; d <= hasta && out.length < 400; d = sumarDias(d, 1)) out.push(d)
    return out
}
function fechaCortaDe(ymd: string) {
    return fmtFechaTextoCol(ymd, { day: 'numeric', month: 'short' })
}
function fechaColDeISO(iso: string) {
    return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}
function horaColDeISO(iso: string) {
    return Number(new Date(iso).toLocaleString('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', hour12: false }))
}

// ── Atajos de fecha ────────────────────────────────────────────
function getAtajoFechas() {
    const hoyStr = hoy()
    const [y, m, d] = hoyStr.split('-').map(Number)
    const diaSemana = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7 // lunes = 0
    return [
        { label: 'Hoy', desde: hoyStr, hasta: hoyStr },
        { label: 'Ayer', desde: sumarDias(hoyStr, -1), hasta: sumarDias(hoyStr, -1) },
        { label: 'Esta semana', desde: sumarDias(hoyStr, -diaSemana), hasta: hoyStr },
        { label: 'Este mes', desde: hoyStr.slice(0, 8) + '01', hasta: hoyStr },
    ]
}

const inputCls = `w-full px-3 py-2.5 text-sm rounded-xl border border-line
  focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand
  bg-surface text-ink transition-all`

// ── Modal confirmar eliminar ───────────────────────────────────
function ModalEliminar({ registro, onConfirm, onClose, cargando }: {
    registro: Registro; onConfirm: () => void; onClose: () => void; cargando: boolean
}) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-surface rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden">
                <div className="bg-red-50 border-b border-red-100 px-5 py-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center shrink-0">
                        <Trash2 size={18} className="text-red-600 dark:text-red-400" />
                    </div>
                    <div>
                        <p className="font-bold text-red-800 dark:text-red-200 text-sm">Eliminar registro</p>
                        <p className="text-xs text-red-400 mt-0.5">Esta acción no se puede deshacer</p>
                    </div>
                    <button onClick={onClose} className="ml-auto p-1.5 text-red-300 hover:text-red-600 transition-colors">
                        <X size={16} />
                    </button>
                </div>
                <div className="px-5 py-4 space-y-3">
                    <div className="bg-surface-2 rounded-xl p-4 space-y-2.5">
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-muted-ink">Recibo</span>
                            <span className="font-mono font-bold text-ink">#{registro.numero_recibo}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-muted-ink">Placa</span>
                            <span className="font-black text-ink tracking-widest text-sm">{registro.placa?.toUpperCase() || '—'}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-muted-ink">Visita a</span>
                            <span className="text-xs text-ink-2 text-right max-w-[180px] truncate">{registro.visita_a || '—'}</span>
                        </div>
                        {(registro.valor_cobrado || 0) > 0 && (
                            <div className="border-t border-line-soft pt-2.5">
                                <div className="flex justify-between items-center">
                                    <span className="text-xs font-bold text-red-600 dark:text-red-400">Se descontará</span>
                                    <span className="font-black text-red-600 dark:text-red-400">− {formatPesos(registro.valor_cobrado)}</span>
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="flex items-start gap-2 px-1">
                        <AlertTriangle size={12} className="text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-xs text-muted-ink">Quedará en el historial de auditoría con tu nombre y la hora exacta.</p>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={onClose} disabled={cargando}
                            className="flex-1 py-2.5 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 transition-colors disabled:opacity-50">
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

// ── Placa: solo las letras con el ícono del tipo ───────────────
function PlacaReg({ placa, tipo }: { placa: string | null; tipo: string }) {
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
function FilaRegistro({ r, esAdmin, onEliminar }: {
    r: Registro; esAdmin: boolean; onEliminar: (r: Registro) => void
}) {
    const [abierta, setAbierta] = useState(false)
    const pagado = r.estado_pago === 'pagado'
    const tieneValor = (r.valor_cobrado || 0) > 0

    return (
        <div className={!pagado ? 'bg-amber-50/60' : ''}>
            <button
                type="button"
                onClick={() => setAbierta(a => !a)}
                aria-expanded={abierta}
                className="w-full grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 px-4 py-3.5 text-left outline-none transition-colors
                    lg:grid-cols-[12rem_minmax(0,1fr)_7.5rem_8rem_1.5rem] lg:gap-x-4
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
                            #{r.numero_recibo} · {formatFecha(r.fecha_entrada)} · {duracion(r.fecha_entrada, r.fecha_salida)}
                        </span>
                    </p>
                </div>

                {/* Estado de pago (en PC columna propia; en celular va junto al valor) */}
                <div className="hidden lg:block">
                    {pagado
                        ? <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={11} /> Pagado</span>
                        : <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-700 dark:text-amber-300"><AlertCircle size={11} /> Pendiente</span>}
                </div>

                <div className="col-start-2 row-start-1 text-right lg:col-start-auto lg:row-start-auto">
                    <p className={`text-lg font-black leading-none tabular-nums ${tieneValor ? 'text-ink' : 'text-fainter'}`}>
                        {tieneValor ? formatPesos(r.valor_cobrado) : 'Gratis'}
                    </p>
                    <span className={`lg:hidden inline-flex items-center gap-1 text-[11px] font-bold mt-1.5
                        ${pagado ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                        {pagado ? <><CheckCircle2 size={11} />Pagado</> : <><AlertCircle size={11} />Pendiente</>}
                    </span>
                </div>

                <ChevronDown size={16} aria-hidden className={`hidden lg:block text-fainter transition-transform ${abierta ? 'rotate-180' : ''}`} />
            </button>

            {abierta && (
                <div className="px-4 pb-4 -mt-1 acc-rise">
                    <div className="rounded-2xl border border-line-soft bg-surface-2 p-3.5 space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {[
                                { l: 'Entrada', v: formatFecha(r.fecha_entrada), i: Clock },
                                { l: 'Salida', v: r.fecha_salida ? formatFecha(r.fecha_salida) : '—', i: Clock },
                                { l: 'Vig. entrada', v: r.vigilante_entrada_nombre || '—', i: ShieldCheck },
                                { l: 'Vig. salida', v: r.vigilante_salida_nombre || '—', i: ShieldCheck },
                            ].map(({ l, v, i: Icono }) => (
                                <div key={l} className="min-w-0">
                                    <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-ink"><Icono size={10} aria-hidden />{l}</p>
                                    <p className="mt-1 text-sm font-bold text-ink truncate tabular-nums">{v}</p>
                                </div>
                            ))}
                        </div>
                        <p className="flex items-center gap-1 text-[11px] font-semibold text-muted-ink">
                            <Hash size={11} aria-hidden /> Recibo {r.numero_recibo} · {r.visita_a || 'Sin destino'}
                        </p>
                        {esAdmin && (
                            <button onClick={() => onEliminar(r)}
                                className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-100 bg-surface text-xs font-bold text-red-500 hover:bg-red-50 transition-colors">
                                <Trash2 size={13} /> Eliminar registro
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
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

// Barra dividida en dos partes (p. ej. pagados / pendientes)
function BarraDoble({ a, b, claseA, claseB }: { a: number; b: number; claseA: string; claseB: string }) {
    const t = a + b
    return (
        <div className="flex h-2 rounded-full bg-surface-3 overflow-hidden" aria-hidden>
            <span className={`h-full ${claseA}`} style={{ width: t ? `${(a / t) * 100}%` : '0%' }} />
            <span className={`h-full ${claseB}`} style={{ width: t ? `${(b / t) * 100}%` : '0%' }} />
        </div>
    )
}

// Control segmentado (Todos / Carros / Motos …)
function Segmentado<T extends string>({ valor, opciones, onChange, etiqueta }: {
    valor: T; opciones: { v: T; label: string }[]; onChange: (v: T) => void; etiqueta: string
}) {
    return (
        <div role="tablist" aria-label={etiqueta}
            className="grid gap-0.5 bg-surface-2 border border-line rounded-xl p-1"
            style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
            {opciones.map(o => (
                <button key={o.v} role="tab" aria-selected={valor === o.v} onClick={() => onChange(o.v)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all
                        ${valor === o.v ? 'bg-header text-white shadow-sm' : 'text-muted-ink hover:text-ink'}`}>
                    {o.label}
                </button>
            ))}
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
    const [esAdminReal, setEsAdmin] = useState(false)
    // Eliminar registros: admin, o vigilante con ese permiso (Configuración → Permisos)
    const config = useConfig()  // el hook SIEMPRE se llama (nunca dentro de un ||)
    const esAdmin = esAdminReal || config.permisos.eliminar_registros
    const [montado, setMontado] = useState(false) // evita desajuste de hidratación con fechas
    const [truncado, setTruncado] = useState(false)
    const [total, setTotal] = useState(0)
    const [atajoActivo, setAtatjoActivo] = useState('Hoy')
    const [rango, setRango] = useState({ desde: hoy(), hasta: hoy() }) // rango de la última consulta
    const [barSel, setBarSel] = useState<number | null>(null)

    const [registroAEliminar, setRegistroAEliminar] = useState<Registro | null>(null)
    const [eliminando, setEliminando] = useState(false)
    const [errorEliminar, setErrorEliminar] = useState('')

    const [filtros, setFiltros] = useState<FiltrosReporte>({
        desde: hoy(), hasta: hoy(),
        tipo_vehiculo: 'todos', placa: '', estado_pago: 'todos', vigilante_id: 'todos',
    })

    const cargarDatos = (f: FiltrosReporte) => {
        setRango({ desde: f.desde, hasta: f.hasta })
        setBarSel(null)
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
        setMontado(true)
        getVigilantes().then(setVigilantes)
        cargarDatos(filtros)
    }, [])

    // Todo cambio de filtro (excepto escribir la placa) se aplica al instante
    const aplicar = (cambios: Partial<FiltrosReporte>, atajo = '') => {
        const nf = { ...filtros, ...cambios }
        setFiltros(nf)
        setAtatjoActivo(atajo)
        cargarDatos(nf)
    }
    const aplicarAtajo = (a: { label: string; desde: string; hasta: string }) => aplicar({ desde: a.desde, hasta: a.hasta }, a.label)
    const cambiarFecha = (campo: 'desde' | 'hasta', valor: string) => {
        if (!valor) return setFiltros(f => ({ ...f, [campo]: valor }))
        const nf = { ...filtros, [campo]: valor }
        if (nf.desde > nf.hasta) { if (campo === 'desde') nf.hasta = valor; else nf.desde = valor }
        setFiltros(nf); setAtatjoActivo(''); cargarDatos(nf)
    }
    const handleBuscar = () => cargarDatos(filtros)

    const handleConfirmarEliminar = async () => {
        if (!registroAEliminar) return
        setEliminando(true)
        setErrorEliminar('')
        const { ok, error } = await eliminarRegistro(registroAEliminar.id)
        if (!ok) { setErrorEliminar(error || 'Error al eliminar'); setEliminando(false); return }
        setRegistros(prev => prev.filter(r => r.id !== registroAEliminar.id))
        setResumen((prev: any) => {
            if (!prev) return prev
            const valor = registroAEliminar.estado_pago === 'pendiente' ? 0 : (registroAEliminar.valor_cobrado || 0)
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
    const ingreso = (r: Registro) => (r.estado_pago === 'pendiente' ? 0 : (r.valor_cobrado || 0))

    // ── Datos de la gráfica: ingresos por hora (un día), por día (hasta ~3 meses) o por mes ──
    const unaFecha = rango.desde === rango.hasta
    const dias = diasEntre(rango.desde, rango.hasta)
    const unidad: 'hora' | 'dia' | 'mes' = unaFecha ? 'hora' : dias.length <= 92 ? 'dia' : 'mes'
    type Barra = { clave: string; etiqueta: string; largo: string; total: number; n: number }
    let barras: Barra[] = []
    if (unidad === 'hora') {
        const porHora: Record<number, { total: number; n: number }> = {}
        for (const r of registros) {
            const h = horaColDeISO(r.fecha_salida || r.fecha_entrada)
            const c = (porHora[h] ||= { total: 0, n: 0 })
            c.total += ingreso(r); c.n++
        }
        const horas = Object.keys(porHora).map(Number)
        if (horas.length) {
            const ini = Math.min(...horas), fin = Math.max(...horas, ini + 7)
            for (let h = ini; h <= Math.min(23, fin); h++) {
                const hh = h % 12 === 0 ? 12 : h % 12
                barras.push({ clave: String(h), etiqueta: `${hh}${h < 12 ? 'a' : 'p'}`, largo: `${hh}:00 ${h < 12 ? 'a. m.' : 'p. m.'}`, total: porHora[h]?.total || 0, n: porHora[h]?.n || 0 })
            }
        }
    } else if (unidad === 'dia') {
        const porDia: Record<string, { total: number; n: number }> = {}
        for (const r of registros) {
            const d = fechaColDeISO(r.fecha_salida || r.fecha_entrada)
            const c = (porDia[d] ||= { total: 0, n: 0 })
            c.total += ingreso(r); c.n++
        }
        barras = dias.map(d => ({ clave: d, etiqueta: String(Number(d.slice(8))), largo: fechaCortaDe(d), total: porDia[d]?.total || 0, n: porDia[d]?.n || 0 }))
    } else {
        const porMes: Record<string, { total: number; n: number }> = {}
        for (const r of registros) {
            const m = fechaColDeISO(r.fecha_salida || r.fecha_entrada).slice(0, 7)
            const c = (porMes[m] ||= { total: 0, n: 0 })
            c.total += ingreso(r); c.n++
        }
        barras = Object.keys(porMes).sort().map(m => ({
            clave: m, etiqueta: fmtFechaTextoCol(m + '-01', { month: 'short' }), largo: fmtFechaTextoCol(m + '-01', { month: 'long', year: 'numeric' }),
            total: porMes[m].total, n: porMes[m].n,
        }))
    }
    const maxBarra = Math.max(0, ...barras.map(b => b.total))
    const idxMejor = maxBarra > 0 ? barras.findIndex(b => b.total === maxBarra) : -1
    const idxMostrado = barSel ?? idxMejor
    const barraMostrada = idxMostrado >= 0 ? barras[idxMostrado] : null

    // ── Desglose ──
    const pagados = registros.filter(r => r.estado_pago !== 'pendiente')
    const pendientes = registros.filter(r => r.estado_pago === 'pendiente')
    const porCobrar = pendientes.reduce((s, r) => s + (r.valor_cobrado || 0), 0)
    const carrosR = registros.filter(r => r.tipo_vehiculo?.toLowerCase() === 'carro')
    const motosR = registros.filter(r => r.tipo_vehiculo?.toLowerCase() === 'moto')
    const ingCarros = carrosR.reduce((s, r) => s + ingreso(r), 0)
    const ingMotos = motosR.reduce((s, r) => s + ingreso(r), 0)
    const porVigilante = Object.entries(registros.reduce((acc: Record<string, { n: number; total: number }>, r) => {
        const nombre = r.vigilante_entrada_nombre || 'Sin dato'
        const c = (acc[nombre] ||= { n: 0, total: 0 })
        c.n++; c.total += ingreso(r)
        return acc
    }, {})).sort((a, b) => b[1].total - a[1].total || b[1].n - a[1].n).slice(0, 4)
    const maxVig = Math.max(1, ...porVigilante.map(([, v]) => v.total))

    const subtituloRango = unaFecha
        ? fmtFechaTextoCol(rango.desde, { weekday: 'long', day: 'numeric', month: 'long' })
        : `${fechaCortaDe(rango.desde)} → ${fechaCortaDe(rango.hasta)}`
    const hayFiltrosExtra = filtros.tipo_vehiculo !== 'todos' || filtros.estado_pago !== 'todos' || filtros.vigilante_id !== 'todos' || !!filtros.placa
    const limpiar = () => aplicar({ tipo_vehiculo: 'todos', estado_pago: 'todos', vigilante_id: 'todos', placa: '' }, atajoActivo)

    return (
        <div className="min-h-dvh bg-app">
            <Sidebar />
            <div className="ml-[var(--rail-w)] pt-[var(--topbar-h)]">
                <main className="w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-4 sm:space-y-5 fade-in">

                    {/* ══ ENCABEZADO ══ */}
                    <header className="flex items-end justify-between gap-3">
                        <div className="min-w-0">
                            <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-ember">
                                <TrendingUp size={13} aria-hidden /> Informe de ingresos
                            </p>
                            <h1 className="mt-1.5 text-2xl sm:text-3xl font-black text-ink tracking-tight leading-none">Reportes</h1>
                            <p className="mt-2 text-sm text-muted-ink capitalize" suppressHydrationWarning>{montado ? subtituloRango : '\u00A0'}</p>
                        </div>
                        {registros.length > 0 && (
                            <button onClick={handleCSV}
                                className="shrink-0 h-12 flex items-center gap-2 px-4 rounded-2xl border border-line bg-surface text-sm font-bold text-ink-2 hover:bg-surface-2 active:scale-[0.97] transition-all">
                                <Download size={16} className="text-emerald-500" />
                                <span className="hidden sm:inline">Exportar CSV</span>
                                <span className="sm:hidden">CSV</span>
                            </button>
                        )}
                    </header>

                    {/* ══ BARRA DE CONTROL: período y filtros (se aplican al instante) ══ */}
                    <section aria-label="Filtros" className="rounded-2xl border border-line bg-surface p-3 sm:p-4 space-y-3">
                        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
                            <div className="flex items-center gap-2 flex-wrap">
                                <CalendarDays size={15} className="text-faint shrink-0" aria-hidden />
                                {atajos.map(a => (
                                    <button key={a.label} onClick={() => aplicarAtajo(a)} aria-pressed={atajoActivo === a.label}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all
                                            ${atajoActivo === a.label ? 'bg-header text-white shadow-sm' : 'bg-surface-2 text-ink-2 hover:bg-surface-3'}`}>
                                        {a.label}
                                    </button>
                                ))}
                            </div>
                            <div className="flex items-center gap-2 xl:ml-auto">
                                <input type="date" value={filtros.desde} max={hoy()} aria-label="Desde"
                                    onChange={e => cambiarFecha('desde', e.target.value)}
                                    className="flex-1 xl:flex-initial min-w-0 text-sm px-3 py-2 rounded-xl border border-line text-ink-2 focus:outline-none focus:border-brand bg-surface" />
                                <span className="text-fainter text-xs shrink-0">—</span>
                                <input type="date" value={filtros.hasta} max={hoy()} aria-label="Hasta"
                                    onChange={e => cambiarFecha('hasta', e.target.value)}
                                    className="flex-1 xl:flex-initial min-w-0 text-sm px-3 py-2 rounded-xl border border-line text-ink-2 focus:outline-none focus:border-brand bg-surface" />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[auto_auto_minmax(0,14rem)_minmax(0,1fr)] gap-2.5 items-center">
                            <Segmentado etiqueta="Tipo de vehículo" valor={(filtros.tipo_vehiculo || 'todos') as 'todos' | 'carro' | 'moto'}
                                onChange={v => aplicar({ tipo_vehiculo: v }, atajoActivo)}
                                opciones={[{ v: 'todos', label: 'Todos' }, { v: 'carro', label: 'Carros' }, { v: 'moto', label: 'Motos' }]} />
                            <Segmentado etiqueta="Estado de pago" valor={(filtros.estado_pago || 'todos') as 'todos' | 'pagado' | 'pendiente'}
                                onChange={v => aplicar({ estado_pago: v }, atajoActivo)}
                                opciones={[{ v: 'todos', label: 'Todos' }, { v: 'pagado', label: 'Pagados' }, { v: 'pendiente', label: 'Pendientes' }]} />
                            <select value={filtros.vigilante_id} aria-label="Vigilante"
                                onChange={e => aplicar({ vigilante_id: e.target.value }, atajoActivo)}
                                className={`${inputCls} h-11`}>
                                <option value="todos">Todos los vigilantes</option>
                                {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                            </select>
                            <div className="flex items-center gap-2 sm:col-span-2 xl:col-span-1">
                                <div className="relative flex-1 min-w-0">
                                    <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none" aria-hidden />
                                    <input value={filtros.placa || ''}
                                        onChange={e => setFiltros(f => ({ ...f, placa: e.target.value.toUpperCase() }))}
                                        onKeyDown={e => e.key === 'Enter' && handleBuscar()}
                                        placeholder="Placa…" aria-label="Buscar placa"
                                        className={`${inputCls} h-11 pl-10 pr-9 font-bold uppercase placeholder:normal-case placeholder:font-normal placeholder:text-faint`} />
                                    {filtros.placa && (
                                        <button onClick={() => aplicar({ placa: '' }, atajoActivo)} aria-label="Borrar placa"
                                            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-muted-ink hover:bg-surface-3">
                                            <X size={13} />
                                        </button>
                                    )}
                                </div>
                                <button onClick={handleBuscar} disabled={isPending}
                                    className="shrink-0 h-11 flex items-center gap-2 px-4 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black
                                        hover:brightness-105 active:scale-[0.97] transition-all disabled:opacity-60 shadow-[0_10px_20px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)]">
                                    <Search size={14} /> <span className="hidden sm:inline">{isPending ? 'Buscando…' : 'Buscar'}</span>
                                </button>
                            </div>
                        </div>

                        {hayFiltrosExtra && (
                            <button onClick={limpiar} className="text-xs font-bold text-muted-ink hover:text-red-500 flex items-center gap-1 transition-colors">
                                <X size={12} /> Limpiar filtros
                            </button>
                        )}
                    </section>

                    {truncado && (
                        <div className="flex items-center gap-2.5 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl">
                            <AlertCircle size={15} className="text-amber-500 shrink-0" />
                            <p className="text-xs text-amber-700 dark:text-amber-300">
                                Hay {total.toLocaleString()} registros y se muestran los {REPORTE_MAX_REGISTROS.toLocaleString()} más recientes. Reduce el rango de fechas para verlos todos.
                            </p>
                        </div>
                    )}

                    {errorEliminar && (
                        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-100 rounded-xl">
                            <AlertTriangle size={14} className="text-red-400 shrink-0" />
                            <p className="text-xs text-red-600 dark:text-red-400">{errorEliminar}</p>
                            <button onClick={() => setErrorEliminar('')} className="ml-auto text-red-300 hover:text-red-500"><X size={13} /></button>
                        </div>
                    )}

                    {/* ══ RESUMEN ══ */}
                    {resumen && (
                        <section aria-label="Resumen" className={`grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 transition-opacity ${isPending ? 'opacity-60' : ''}`}>
                            <Tile etiqueta="Total ingresos" valor={formatPesos(resumen.totalIngresos)} sub={`${pagados.length} cobros pagados`} icono={TrendingUp} />
                            <Tile etiqueta="Registros" valor={String(resumen.totalRegistros)} sub={pendientes.length > 0 ? `${pendientes.length} pendientes` : 'Todo pagado'} icono={Receipt} />
                            <Tile etiqueta="Carros" valor={String(resumen.carros)} sub={`${formatPesos(ingCarros)} en ingresos`} icono={Car} />
                            <Tile etiqueta="Motos" valor={String(resumen.motos)} sub={`${formatPesos(ingMotos)} en ingresos`} icono={Bike} />
                        </section>
                    )}

                    {/* ══ GRÁFICA + DESGLOSE ══ */}
                    {buscado && registros.length > 0 && (
                        <div className={`grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 transition-opacity ${isPending ? 'opacity-60' : ''}`}>
                            <section aria-label="Ingresos" className="rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)]">
                                <div className="flex items-start justify-between gap-3 mb-4">
                                    <div className="min-w-0">
                                        <p className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">
                                            <BarChart3 size={13} className="text-ember" aria-hidden />
                                            Ingresos por {unidad === 'hora' ? 'hora' : unidad === 'dia' ? 'día' : 'mes'}
                                        </p>
                                        <p className="mt-2 text-2xl font-black text-ink tabular-nums leading-none">
                                            {barraMostrada ? formatPesos(barraMostrada.total) : formatPesos(0)}
                                        </p>
                                    </div>
                                    {barraMostrada && (
                                        <div className="text-right shrink-0">
                                            <p className="text-xs font-bold text-ink-2 capitalize">{barraMostrada.largo}</p>
                                            <p className="text-[11px] text-muted-ink mt-0.5">
                                                {barSel === null && idxMejor >= 0 ? `Mejor ${unidad === 'hora' ? 'hora' : unidad === 'dia' ? 'día' : 'mes'} · ` : ''}{barraMostrada.n} registro{barraMostrada.n !== 1 ? 's' : ''}
                                            </p>
                                        </div>
                                    )}
                                </div>

                                {maxBarra === 0 ? (
                                    <p className="text-sm text-muted-ink py-10 text-center">No hay ingresos pagados en este período.</p>
                                ) : (
                                    <div className="overflow-x-auto -mx-1 px-1 pb-1">
                                        <div className="flex items-end gap-1.5 h-44 sm:h-52" style={{ minWidth: barras.length > 24 ? `${barras.length * 1.75}rem` : undefined }}>
                                            {barras.map((b, i) => {
                                                const alto = b.total > 0 ? Math.max(4, (b.total / maxBarra) * 100) : 0
                                                const activo = i === idxMostrado
                                                return (
                                                    <button key={b.clave} type="button" onClick={() => setBarSel(barSel === i ? null : i)}
                                                        title={`${b.largo}: ${formatPesos(b.total)} · ${b.n} registro${b.n !== 1 ? 's' : ''}`}
                                                        aria-label={`${b.largo}: ${formatPesos(b.total)}`}
                                                        className="group flex-1 min-w-[1.25rem] h-full flex flex-col justify-end items-stretch gap-1.5 outline-none">
                                                        <span className="flex-1 flex items-end">
                                                            <span className={`w-full rounded-t-lg transition-all
                                                                ${b.total > 0
                                                                    ? (activo ? 'bg-gradient-to-t from-brand to-brand-2' : 'bg-brand/35 group-hover:bg-brand/60 group-focus-visible:bg-brand/60')
                                                                    : 'bg-surface-3'}`}
                                                                style={{ height: b.total > 0 ? `${alto}%` : '3px' }} />
                                                        </span>
                                                        <span className={`text-[10px] font-bold text-center tabular-nums leading-none ${activo ? 'text-ink' : 'text-muted-ink'}`}>{b.etiqueta}</span>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )}
                            </section>

                            <section aria-label="Desglose" className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-5 shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)]">
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">Estado de pago</p>
                                        <p className="text-xs font-black text-ink tabular-nums">{pagados.length} / {registros.length}</p>
                                    </div>
                                    <BarraDoble a={pagados.length} b={pendientes.length} claseA="bg-emerald-500" claseB="bg-amber-500" />
                                    <div className="mt-2.5 flex items-center justify-between gap-3 text-xs">
                                        <span className="flex items-center gap-1.5 text-muted-ink"><span className="w-2 h-2 rounded-full bg-emerald-500" /> {pagados.length} pagados</span>
                                        <span className="flex items-center gap-1.5 text-muted-ink"><span className="w-2 h-2 rounded-full bg-amber-500" /> {pendientes.length} pendientes{porCobrar > 0 && <span className="font-bold text-ink-2"> · {formatPesos(porCobrar)}</span>}</span>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">Por tipo de vehículo</p>
                                        <p className="text-xs font-black text-ink tabular-nums">{carrosR.length + motosR.length}</p>
                                    </div>
                                    <BarraDoble a={carrosR.length} b={motosR.length} claseA="bg-brand" claseB="bg-fuchsia-500" />
                                    <div className="mt-2.5 flex items-center justify-between gap-3 text-xs">
                                        <span className="flex items-center gap-1.5 text-muted-ink"><span className="w-2 h-2 rounded-full bg-brand" /> {carrosR.length} carros</span>
                                        <span className="flex items-center gap-1.5 text-muted-ink"><span className="w-2 h-2 rounded-full bg-fuchsia-500" /> {motosR.length} motos</span>
                                    </div>
                                </div>

                                <div>
                                    <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink mb-2.5">Por vigilante (entrada)</p>
                                    <div className="space-y-3">
                                        {porVigilante.map(([nombre, v]) => (
                                            <div key={nombre}>
                                                <div className="flex items-center justify-between gap-2 text-xs">
                                                    <span className="font-bold text-ink-2 truncate">{nombre}</span>
                                                    <span className="text-muted-ink tabular-nums shrink-0">{v.n} · <span className="font-black text-ink">{formatPesos(v.total)}</span></span>
                                                </div>
                                                <div className="mt-1.5 h-1.5 rounded-full bg-surface-3 overflow-hidden" aria-hidden>
                                                    <span className="block h-full rounded-full bg-gradient-to-r from-brand to-brand-2" style={{ width: `${(v.total / maxVig) * 100}%`, minWidth: v.n > 0 ? '4px' : 0 }} />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </section>
                        </div>
                    )}

                    {/* ══ REGISTROS ══ */}
                    <section aria-label="Registros" className="rounded-2xl border border-line bg-surface shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] overflow-hidden">
                        <div className="px-4 py-3.5 bg-header flex items-center justify-between gap-3">
                            <p className="text-sm font-black text-white">
                                {isPending ? <span className="animate-pulse">Buscando…</span>
                                    : !buscado ? 'Registros'
                                        : registros.length === 0 ? 'Sin resultados'
                                            : `${registros.length.toLocaleString()} registro${registros.length !== 1 ? 's' : ''}`}
                            </p>
                            {buscado && registros.length > 0 && (
                                <p className="text-[11px] text-white/50 hidden sm:block">Toca una fila para ver el detalle</p>
                            )}
                        </div>

                        {isPending && registros.length === 0 ? (
                            <div className="divide-y divide-line-soft" aria-busy="true">
                                {[1, 2, 3, 4].map(i => (
                                    <div key={i} className="px-4 py-4 flex items-center gap-3 animate-pulse">
                                        <div className="w-11 h-11 rounded-xl bg-surface-3" />
                                        <div className="flex-1 space-y-2"><div className="h-3.5 w-28 bg-surface-3 rounded" /><div className="h-2.5 w-44 bg-surface-3 rounded" /></div>
                                        <div className="h-4 w-16 bg-surface-3 rounded" />
                                    </div>
                                ))}
                            </div>
                        ) : buscado && registros.length > 0 ? (
                            <>
                                <div className="hidden lg:grid grid-cols-[12rem_minmax(0,1fr)_7.5rem_8rem_1.5rem] gap-x-4 px-4 py-2.5 border-b border-line-soft bg-surface-2
                                    text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">
                                    <span>Placa</span><span>Visita · recibo · entrada · duración</span><span>Pago</span><span>Cobrado</span><span />
                                </div>
                                <div className={`divide-y divide-line-soft transition-opacity ${isPending ? 'opacity-60' : ''}`}>
                                    {registros.map(r => (
                                        <FilaRegistro key={r.id} r={r} esAdmin={esAdmin}
                                            onEliminar={reg => { setErrorEliminar(''); setRegistroAEliminar(reg) }} />
                                    ))}
                                </div>
                            </>
                        ) : buscado && (
                            <div className="py-16 flex flex-col items-center text-center px-4">
                                <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center mb-4">
                                    <Car size={30} strokeWidth={1.3} className="text-faint" />
                                </div>
                                <p className="font-bold text-ink mb-1">Sin registros para este período</p>
                                <p className="text-sm text-muted-ink">Prueba cambiando las fechas o los filtros</p>
                            </div>
                        )}
                    </section>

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