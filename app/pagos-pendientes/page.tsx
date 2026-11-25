'use client'

import { useState, useEffect, useTransition } from 'react'
import { getPagosPendientes, marcarComoPagado } from './actions'
import { useConfig } from '@/lib/config-store'
import { Sidebar } from '@/components/sidebar'
import {
    AlertCircle, CheckCircle2, Car, Bike, Zap, Wallet, RefreshCw, TrendingUp, Search, X,
    Building2, Clock, ShieldCheck, Hourglass,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { fmtCol } from '@/lib/utils'

function formatFecha(iso: string) {
    return fmtCol(iso, { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}
function formatPesos(n: number) {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
// Días transcurridos desde la salida — qué tan atrasado está cada pago.
function diasDesde(iso: string) {
    return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000))
}

type Pendiente = {
    id: string; placa: string; tipo_vehiculo: string; visita_a: string
    fecha_entrada: string; fecha_salida: string; valor_cobrado: number
    motivo_pendiente: string | null; numero_recibo: number; vigilante_nombre: string
}

// ── Columnas por antigüedad ────────────────────────────────────
type Cubeta = 'hoy' | 'semana' | 'quincena' | 'critico'
const CUBETAS: { id: Cubeta; label: string; corto: string; dot: string; barra: string; chip: string; vacio: string }[] = [
    { id: 'hoy', label: 'Salieron hoy', corto: 'Hoy', dot: 'bg-emerald-500', barra: 'from-emerald-400 to-emerald-500', chip: 'bg-surface-3 text-muted-ink', vacio: 'Ninguno hoy' },
    { id: 'semana', label: '1 a 7 días', corto: '1–7 d', dot: 'bg-brand', barra: 'from-brand to-brand-2', chip: 'bg-tint-amber text-ember', vacio: 'Nada en esta franja' },
    { id: 'quincena', label: '8 a 14 días', corto: '8–14 d', dot: 'bg-amber-500', barra: 'from-amber-400 to-amber-500', chip: 'bg-amber-100 text-amber-700 dark:text-amber-300', vacio: 'Nada en esta franja' },
    { id: 'critico', label: 'Más de 14 días', corto: '+14 d', dot: 'bg-rose-500', barra: 'from-rose-400 to-rose-500', chip: 'bg-red-50 text-red-600 dark:text-red-300', vacio: 'Nada atrasado' },
]
function cubetaDe(dias: number): Cubeta {
    if (dias <= 0) return 'hoy'
    if (dias <= 7) return 'semana'
    if (dias <= 14) return 'quincena'
    return 'critico'
}
function textoAntiguedad(dias: number) {
    if (dias <= 0) return 'Hoy'
    if (dias === 1) return 'Ayer'
    return `Hace ${dias} días`
}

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

// ── Tarjeta de un pago pendiente ───────────────────────────────
function TarjetaPago({ r, confirmando, puedePagar, onPedirConfirmar, onCancelar, onPagar }: {
    r: Pendiente; confirmando: boolean; puedePagar: boolean
    onPedirConfirmar: () => void; onCancelar: () => void; onPagar: () => void
}) {
    const dias = diasDesde(r.fecha_salida)
    const cub = CUBETAS.find(c => c.id === cubetaDe(dias))!
    const tieneValor = (r.valor_cobrado || 0) > 0
    return (
        <article className="rounded-2xl border border-line bg-surface p-3.5 shadow-[0_1px_2px_rgba(28,22,48,0.04)] hover:border-tint-amber-line transition-colors">
            <div className="flex items-start justify-between gap-3">
                <PlacaReg placa={r.placa} tipo={r.tipo_vehiculo} />
                <div className="text-right shrink-0">
                    <p className={`text-lg font-black leading-none tabular-nums ${tieneValor ? 'text-ink' : 'text-fainter'}`}>
                        {tieneValor ? formatPesos(r.valor_cobrado) : 'Sin cobro'}
                    </p>
                    <span className={`inline-block mt-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${cub.chip}`}>{textoAntiguedad(dias)}</span>
                </div>
            </div>

            <div className="mt-3 space-y-1.5 text-xs">
                <p className="flex items-center gap-1.5 font-extrabold text-ink-2 min-w-0">
                    <Building2 size={12} className="text-muted-ink shrink-0" aria-hidden />
                    <span className="truncate">{r.visita_a || 'Sin destino'}</span>
                </p>
                <p className="flex items-center gap-1.5 text-muted-ink font-semibold min-w-0">
                    <Clock size={12} className="shrink-0" aria-hidden />
                    <span className="truncate tabular-nums">Salió {formatFecha(r.fecha_salida)} · #{r.numero_recibo}</span>
                </p>
                <p className="flex items-center gap-1.5 text-muted-ink font-semibold min-w-0">
                    <ShieldCheck size={12} className="shrink-0" aria-hidden />
                    <span className="truncate">{r.vigilante_nombre || '—'}</span>
                </p>
            </div>

            {r.motivo_pendiente && (
                <div className="mt-3 flex items-start gap-2 px-3 py-2.5 rounded-xl bg-tint-amber border border-tint-amber-line">
                    <AlertCircle size={13} className="text-ember mt-0.5 shrink-0" aria-hidden />
                    <p className="text-xs text-ember break-words min-w-0">{r.motivo_pendiente}</p>
                </div>
            )}

            {puedePagar && <div className="mt-3.5">
                {confirmando ? (
                    <div className="grid grid-cols-2 gap-2">
                        <button onClick={onCancelar}
                            className="py-2.5 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-surface-2 active:scale-[0.98] transition-all">
                            Cancelar
                        </button>
                        <button onClick={onPagar}
                            className="py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 active:scale-[0.98] transition-all">
                            Confirmar pago
                        </button>
                    </div>
                ) : (
                    <button onClick={onPedirConfirmar}
                        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:text-emerald-300
                            text-sm font-bold hover:bg-emerald-100 active:scale-[0.98] transition-all">
                        <CheckCircle2 size={15} /> Marcar pagado
                    </button>
                )}
            </div>}
        </article>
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

export default function PagosPendientesPage() {
    const [pendientes, setPendientes] = useState<Pendiente[]>([])
    const [cargando, setCargando] = useState(true)
    const [confirmId, setConfirmId] = useState<string | null>(null)
    const [isPending, startTransition] = useTransition()
    const [busqueda, setBusqueda] = useState('')
    const [cubetaSel, setCubetaSel] = useState<'todos' | Cubeta>('todos') // solo afecta la vista de celular
    const supabase = createClient()
    const permisosCfg = useConfig().permisos
    const [esAdmin, setEsAdmin] = useState(false)
    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (!session?.user) return
            supabase.from('perfiles').select('rol').eq('id', session.user.id).single().then(({ data }) => setEsAdmin(data?.rol === 'admin'))
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
    const puedePagar = esAdmin || permisosCfg.marcar_pagado

    const cargar = () => {
        startTransition(async () => {
            try {
                const data = await getPagosPendientes()
                setPendientes(data as Pendiente[])
            } catch { }
            setCargando(false)
        })
    }

    useEffect(() => {
        cargar()
        // Tiempo real
        const ch = supabase.channel('pendientes_rt')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, cargar)
            .subscribe()
        return () => { supabase.removeChannel(ch) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const handleMarcarPagado = async (id: string) => {
        try {
            await marcarComoPagado(id)
            setPendientes(p => p.filter(r => r.id !== id))
            setConfirmId(null)
        } catch (err: any) { alert(err.message) }
    }

    // ── Cifras (sobre todos los pendientes) ──
    const totalPendiente = pendientes.reduce((s, r) => s + (r.valor_cobrado || 0), 0)
    const promedio = pendientes.length > 0 ? Math.round(totalPendiente / pendientes.length) : 0
    const masAntiguo = pendientes.reduce<Pendiente | null>((m, r) => (!m || r.fecha_salida < m.fecha_salida ? r : m), null)
    const criticos = pendientes.filter(r => diasDesde(r.fecha_salida) > 14).length

    // ── Filtro por texto y reparto por antigüedad (los más atrasados primero) ──
    const q = busqueda.trim().toLowerCase()
    const visibles = pendientes.filter(r => !q
        || (r.placa || '').toLowerCase().includes(q)
        || (r.visita_a || '').toLowerCase().includes(q)
        || String(r.numero_recibo).includes(q))
        .sort((a, b) => a.fecha_salida.localeCompare(b.fecha_salida))
    const porCubeta = (id: Cubeta) => visibles.filter(r => cubetaDe(diasDesde(r.fecha_salida)) === id)
    const totalDe = (lista: Pendiente[]) => lista.reduce((s, r) => s + (r.valor_cobrado || 0), 0)
    const listaMovil = cubetaSel === 'todos' ? visibles : porCubeta(cubetaSel)

    const tarjeta = (r: Pendiente) => (
        <TarjetaPago key={r.id} r={r} confirmando={confirmId === r.id} puedePagar={puedePagar}
            onPedirConfirmar={() => setConfirmId(r.id)} onCancelar={() => setConfirmId(null)} onPagar={() => handleMarcarPagado(r.id)} />
    )

    return (
        <div className="min-h-dvh bg-app">
            <Sidebar />
            <div className="ml-[var(--rail-w)] pt-[var(--topbar-h)]">
                <main className="w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-4 sm:space-y-5 fade-in">

                    {/* ══ ENCABEZADO ══ */}
                    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="min-w-0">
                            <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-ember">
                                <Wallet size={13} aria-hidden /> Cuentas por cobrar
                            </p>
                            <h1 className="mt-1.5 text-2xl sm:text-3xl font-black text-ink tracking-tight leading-none">Pagos pendientes</h1>
                            <p className="mt-2 text-sm text-muted-ink">Visitantes que salieron sin cancelar, ordenados por antigüedad</p>
                        </div>

                        <div className="flex items-center gap-2.5 w-full lg:w-auto">
                            <div className="relative flex-1 lg:w-[22rem]">
                                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none" aria-hidden />
                                <input
                                    value={busqueda}
                                    onChange={e => setBusqueda(e.target.value)}
                                    placeholder="Buscar placa, destino o recibo…"
                                    aria-label="Buscar pago pendiente"
                                    className="w-full pl-10 pr-10 py-3 text-sm rounded-2xl border border-line bg-surface text-ink
                                        focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/25 placeholder:text-faint transition-all"
                                />
                                {busqueda && (
                                    <button onClick={() => setBusqueda('')} aria-label="Borrar búsqueda"
                                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted-ink hover:bg-surface-3">
                                        <X size={15} />
                                    </button>
                                )}
                            </div>
                            <button onClick={cargar} disabled={isPending} aria-label="Actualizar"
                                className="shrink-0 w-12 h-12 flex items-center justify-center rounded-2xl border border-line bg-surface text-ink-2 hover:bg-surface-2 active:scale-[0.97] transition-all disabled:opacity-50">
                                <RefreshCw size={16} className={isPending ? 'animate-spin' : ''} />
                            </button>
                        </div>
                    </header>

                    {/* ══ RESUMEN ══ */}
                    <section aria-label="Resumen" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                        <Tile etiqueta="Pendientes" valor={String(pendientes.length)}
                            sub={pendientes.length === 0 ? 'Todo al día' : criticos > 0 ? `${criticos} con más de 14 días` : 'Ninguno atrasado'} icono={AlertCircle} />
                        <Tile etiqueta="Por cobrar" valor={formatPesos(totalPendiente)} sub="Suma de todos los pendientes" icono={Wallet} />
                        <Tile etiqueta="Promedio" valor={formatPesos(promedio)} sub="Por registro pendiente" icono={TrendingUp} />
                        <Tile etiqueta="Más antiguo" valor={masAntiguo ? `${diasDesde(masAntiguo.fecha_salida)} d` : '—'}
                            sub={masAntiguo ? `${masAntiguo.placa?.toUpperCase()} · ${textoAntiguedad(diasDesde(masAntiguo.fecha_salida)).toLowerCase()}` : 'Sin pendientes'} icono={Hourglass} />
                    </section>

                    {/* ══ SIN PENDIENTES / CARGANDO ══ */}
                    {pendientes.length === 0 && (
                        <div className="rounded-2xl border border-line bg-surface shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] py-16 flex flex-col items-center text-center px-4">
                            <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center mb-4">
                                <CheckCircle2 size={30} strokeWidth={1.4} className={cargando ? 'text-faint' : 'text-emerald-400'} />
                            </div>
                            <p className="font-bold text-ink mb-1">{cargando ? 'Cargando…' : 'Sin pagos pendientes'}</p>
                            {!cargando && <p className="text-sm text-muted-ink">¡Todo al día! No hay pagos por cobrar.</p>}
                        </div>
                    )}

                    {pendientes.length > 0 && (
                        <>
                            {visibles.length === 0 && (
                                <div className="rounded-2xl border border-line bg-surface py-14 flex flex-col items-center text-center px-4">
                                    <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center mb-3">
                                        <Search size={24} strokeWidth={1.5} className="text-faint" />
                                    </div>
                                    <p className="text-sm font-bold text-muted-ink">Sin resultados</p>
                                    <p className="text-xs text-faint mt-0.5">Prueba con otra placa, destino o número de recibo</p>
                                </div>
                            )}

                            {visibles.length > 0 && (
                                <>
                                    {/* ── Celular: pestañas por antigüedad + una sola lista ── */}
                                    <div className="md:hidden space-y-3">
                                        <div role="tablist" aria-label="Antigüedad" className="flex gap-2 overflow-x-auto scrollbar-none -mx-3 px-3">
                                            {([{ id: 'todos' as const, corto: 'Todos', lista: visibles }, ...CUBETAS.map(c => ({ id: c.id, corto: c.corto, lista: porCubeta(c.id) }))]).map(c => (
                                                <button key={c.id} role="tab" aria-selected={cubetaSel === c.id} onClick={() => setCubetaSel(c.id)}
                                                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-all
                                                        ${cubetaSel === c.id ? 'bg-header text-white border-header shadow-sm' : 'bg-surface text-ink-2 border-line'}`}>
                                                    {c.corto} · {c.lista.length}
                                                </button>
                                            ))}
                                        </div>
                                        {listaMovil.length === 0
                                            ? <p className="text-center text-sm text-muted-ink py-10">Nada en esta franja</p>
                                            : <div className="space-y-3">{listaMovil.map(tarjeta)}</div>}
                                    </div>

                                    {/* ── Tablet y PC: tablero con una columna por antigüedad ── */}
                                    <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-4 gap-3 items-start">
                                        {CUBETAS.map(c => {
                                            const lista = porCubeta(c.id)
                                            return (
                                                <section key={c.id} aria-label={c.label}
                                                    className="rounded-2xl border border-line bg-surface-2 overflow-hidden">
                                                    <div className="bg-surface px-4 pt-3.5 pb-3 border-b border-line-soft">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <p className="flex items-center gap-2 text-sm font-black text-ink">
                                                                <span className={`w-2.5 h-2.5 rounded-full ${c.dot}`} aria-hidden /> {c.label}
                                                            </p>
                                                            <span className="text-[11px] font-black text-muted-ink bg-surface-3 px-2 py-0.5 rounded-md tabular-nums">{lista.length}</span>
                                                        </div>
                                                        <p className="mt-1.5 text-lg font-black text-ink tabular-nums leading-none">{formatPesos(totalDe(lista))}</p>
                                                        <span aria-hidden className={`mt-2.5 block h-1 rounded-full bg-gradient-to-r ${c.barra}`} />
                                                    </div>
                                                    <div className="p-2.5 space-y-2.5">
                                                        {lista.length === 0
                                                            ? <p className="text-center text-xs font-semibold text-faint py-8 border border-dashed border-line rounded-xl">{c.vacio}</p>
                                                            : lista.map(tarjeta)}
                                                    </div>
                                                </section>
                                            )
                                        })}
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
