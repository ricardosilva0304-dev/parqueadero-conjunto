'use client'

import { useState, useEffect, useCallback, useTransition } from 'react'
import { Sidebar } from '@/components/sidebar'
import { createClient } from '@/lib/supabase/client'
import { getHistorialAccesosQR } from '@/app/acceso-qr/actions'
import { fmtCol, hoyCol, fmtFechaTextoCol } from '@/lib/utils'
import {
  LogIn, LogOut, Building2, Camera, Keyboard, ShieldCheck,
  Search, RefreshCw, Inbox, CarFront, Bike, Zap, QrCode, CalendarDays, X, SlidersHorizontal, BarChart3,
} from 'lucide-react'

/** "06:49 p. m." */
function fmtHora(iso: string) {
  return fmtCol(iso, { day: undefined, month: undefined, year: undefined, hour: '2-digit', minute: '2-digit', hour12: true })
}

/** YYYY-MM-DD de un ISO en hora Colombia — para agrupar por día */
function fechaColDeISO(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}

/** Hora del día (0-23) de un ISO en hora Colombia */
function horaColDeISO(iso: string): number {
  return Number(new Date(iso).toLocaleString('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', hour12: false })) % 24
}

/** Resta `n` días a una fecha YYYY-MM-DD (en hora Colombia) */
function restarDias(fechaYMD: string, n: number): string {
  const d = new Date(fechaYMD + 'T12:00:00-05:00')
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}

type RangoRapido = 'ayer' | 'hoy' | '7dias' | '30dias' | 'personalizado'

const RANGOS: { v: Exclude<RangoRapido, 'personalizado'>; label: string }[] = [
  { v: 'hoy', label: 'Hoy' },
  { v: 'ayer', label: 'Ayer' },
  { v: '7dias', label: '7 días' },
  { v: '30dias', label: '30 días' },
]

const TORRES = ['5', '6', '7', '8', '1']

/** Traduce el filtro rápido a fechas desde/hasta (YYYY-MM-DD, hora Colombia) */
function rangoAFechas(rango: RangoRapido, desdeCustom: string, hastaCustom: string): { desde?: string; hasta?: string } {
  const hoy = hoyCol()
  switch (rango) {
    case 'hoy': return { desde: hoy, hasta: hoy }
    case 'ayer': { const ayer = restarDias(hoy, 1); return { desde: ayer, hasta: ayer } }
    case '7dias': return { desde: restarDias(hoy, 6), hasta: hoy }
    case '30dias': return { desde: restarDias(hoy, 29), hasta: hoy }
    case 'personalizado': return { desde: desdeCustom || undefined, hasta: hastaCustom || undefined }
  }
}

// La consulta del servidor devuelve como máximo este número de accesos
const LIMITE_CONSULTA = 500

type Acceso = {
  id: string
  tipo_acceso: 'entrada' | 'salida'
  apartamento_torre: string | null
  apartamento_numero: string | null
  placa: string | null
  tipo_vehiculo: string | null
  metodo: 'camara' | 'manual'
  fecha_acceso: string
  vigilante_nombre: string
  titular_o_arrendatario: string | null
}

const POR_PAGINA = 50
const GRAD_SALIDA = 'from-[#9333ea] to-[#4c1d95]'

// ── Piezas visuales ────────────────────────────────────────────
function PillAcceso({ entrada }: { entrada: boolean }) {
  const grad = entrada
    ? 'bg-gradient-to-r from-brand to-brand-2 text-brand-ink shadow-[0_6px_14px_-8px_color-mix(in_srgb,var(--color-brand-2)_80%,transparent)]'
    : `bg-gradient-to-r ${GRAD_SALIDA} text-white shadow-[0_6px_14px_-8px_rgba(76,29,149,0.6)]`
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap ${grad}`}>
      {entrada ? <LogIn size={12} strokeWidth={2.8} /> : <LogOut size={12} strokeWidth={2.8} />}
      {entrada ? 'Entrada' : 'Salida'}
    </span>
  )
}

/** Placa: solo las letras con el ícono del tipo de vehículo */
function PlacaAcc({ placa, tipo }: { placa: string | null; tipo: string | null }) {
  const electrica = placa?.toUpperCase() === 'ELECTRICA'
  const carro = (tipo || '').toLowerCase() === 'carro'
  const Icono = electrica ? Zap : carro ? CarFront : Bike
  const etiqueta = electrica ? 'Eléctrica' : carro ? 'Carro' : 'Moto'
  return (
    <span className="inline-flex items-center gap-3 min-w-0 max-w-full">
      <span className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center
        ${carro || electrica ? 'bg-tint-amber text-ember' : 'bg-fuchsia-50 text-fuchsia-600 dark:text-fuchsia-300'}`}>
        <Icono size={21} strokeWidth={2.2} aria-hidden />
      </span>
      <span className="min-w-0 text-left">
        <span className={`block font-black leading-none truncate tracking-[0.08em] ${placa ? 'text-ink' : 'text-fainter'} ${electrica ? 'text-base' : 'text-lg'}`}>
          {placa ? (electrica ? 'ELÉCTRICA' : placa) : 'Sin placa'}
        </span>
        <span className="block mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">{etiqueta}</span>
      </span>
    </span>
  )
}

/** Un acceso dentro de la línea de tiempo */
function EventoAcceso({ a }: { a: Acceso }) {
  const entrada = a.tipo_acceso === 'entrada'
  const [hhmm, ampm] = (() => { const t = fmtHora(a.fecha_acceso); const i = t.indexOf(' '); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)] })()
  return (
    <li className="grid grid-cols-[3.5rem_1.25rem_minmax(0,1fr)] sm:grid-cols-[4.25rem_1.5rem_minmax(0,1fr)] gap-x-2 sm:gap-x-3">
      {/* Hora */}
      <div className="pt-3.5 text-right">
        <p className="text-sm font-black text-ink tabular-nums leading-none">{hhmm}</p>
        <p className="mt-1 text-[10px] font-bold uppercase text-muted-ink leading-none">{ampm}</p>
      </div>

      {/* Hilo con el punto del evento */}
      <div className="relative">
        <span aria-hidden className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-px bg-line" />
        <span aria-hidden className={`absolute left-1/2 -translate-x-1/2 top-[1.1rem] w-3.5 h-3.5 rounded-full ring-4 ring-[var(--color-surface)] bg-gradient-to-br ${entrada ? 'from-brand to-brand-2' : GRAD_SALIDA}`} />
      </div>

      {/* Tarjeta del evento */}
      <div className="pb-3">
        <div className="rounded-2xl border border-line bg-surface hover:border-tint-amber-line transition-colors p-3.5
          grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3">
          <div className="min-w-0"><PlacaAcc placa={a.placa} tipo={a.tipo_vehiculo} /></div>
          <div className="justify-self-end sm:order-3"><PillAcceso entrada={entrada} /></div>
          <div className="col-span-2 sm:col-span-1 sm:order-2 min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
              <Building2 size={13} className="text-muted-ink shrink-0" aria-hidden />
              T{a.apartamento_torre || '—'} · Apto {a.apartamento_numero || '—'}
            </p>
            {a.titular_o_arrendatario && (
              <p className="mt-0.5 text-xs font-semibold uppercase text-ink-2 truncate">{a.titular_o_arrendatario}</p>
            )}
            <p className="mt-1.5 flex items-center gap-x-3 gap-y-1 flex-wrap text-[11px] font-semibold text-muted-ink">
              <span className="inline-flex items-center gap-1">
                {a.metodo === 'camara' ? <Camera size={11} /> : <Keyboard size={11} />}
                {a.metodo === 'camara' ? 'Escaneo QR' : 'Manual'}
              </span>
              <span className="inline-flex items-center gap-1 uppercase">
                <ShieldCheck size={11} className="shrink-0" />{a.vigilante_nombre || '—'}
              </span>
            </p>
          </div>
        </div>
      </div>
    </li>
  )
}

/** Separador de día dentro de la línea de tiempo */
function CabeceraDia({ fecha, total, esHoy }: { fecha: string; total: number; esHoy: boolean }) {
  return (
    <div className="flex items-center gap-2 pb-3 pt-1">
      <CalendarDays size={14} className={esHoy ? 'text-ember' : 'text-muted-ink'} aria-hidden />
      <span className="text-sm font-black text-ink capitalize">
        {fmtFechaTextoCol(fecha, { weekday: 'long', day: 'numeric', month: 'long' })}
      </span>
      {esHoy && (
        <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-[9px] font-black uppercase tracking-wider">Hoy</span>
      )}
      <span className="text-[11px] font-semibold text-muted-ink ml-auto">{total} acceso{total !== 1 ? 's' : ''}</span>
    </div>
  )
}

function EtiquetaGrupo({ children }: { children: React.ReactNode }) {
  return <p className="px-0.5 mb-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">{children}</p>
}

export default function AccesosQRPage() {
  const [accesos, setAccesos] = useState<Acceso[]>([])
  const [cargando, setCargando] = useState(true)
  const [isPending, startTransition] = useTransition()
  const [torre, setTorre] = useState('')
  const [tipoAcceso, setTipoAcceso] = useState<'todos' | 'entrada' | 'salida'>('todos')
  const [placa, setPlaca] = useState('')
  const [visibleN, setVisibleN] = useState(POR_PAGINA)
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false) // panel de filtros en celular/tablet

  // Periodo — por defecto solo el día de hoy (hora Colombia)
  const [rango, setRango] = useState<RangoRapido>('hoy')
  const [desdeCustom, setDesdeCustom] = useState('')
  const [hastaCustom, setHastaCustom] = useState('')

  const hoy = hoyCol()
  const { desde, hasta } = rangoAFechas(rango, desdeCustom, hastaCustom)
  const variosDias = rango === '7dias' || rango === '30dias' || rango === 'personalizado'

  const elegirPersonalizado = () => {
    // Al abrir "Personalizado" arrancamos con hoy, para no consultar todo el histórico
    if (!desdeCustom && !hastaCustom) { setDesdeCustom(hoy); setHastaCustom(hoy) }
    setRango('personalizado')
  }

  const textoPeriodo =
    rango === 'hoy' ? fmtFechaTextoCol(hoy, { weekday: 'long', day: 'numeric', month: 'long' })
      : rango === 'ayer' ? fmtFechaTextoCol(restarDias(hoy, 1), { weekday: 'long', day: 'numeric', month: 'long' })
        : rango === '7dias' ? 'Últimos 7 días'
          : rango === '30dias' ? 'Últimos 30 días'
            : desde && hasta
              ? (desde === hasta
                ? fmtFechaTextoCol(desde, { day: 'numeric', month: 'long', year: 'numeric' })
                : `${fmtFechaTextoCol(desde, { day: 'numeric', month: 'short' })} – ${fmtFechaTextoCol(hasta, { day: 'numeric', month: 'short', year: 'numeric' })}`)
              : 'Rango personalizado'
  const textoVacio = rango === 'hoy' ? 'hoy' : rango === 'ayer' ? 'ayer' : 'en este periodo'

  const cargar = useCallback(() => {
    startTransition(async () => {
      try {
        const data = await getHistorialAccesosQR({
          torre: torre.trim() || undefined,
          tipo_acceso: tipoAcceso,
          placa: placa.trim() || undefined,
          desde, hasta,
        })
        setAccesos(data as Acceso[])
      } catch { }
      setCargando(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [torre, tipoAcceso, placa, desde, hasta])

  useEffect(() => { cargar() }, [cargar])
  // Al cambiar filtros, volver a la primera página
  useEffect(() => { setVisibleN(POR_PAGINA) }, [torre, tipoAcceso, placa, desde, hasta])

  useEffect(() => {
    const supabase = createClient()
    const ch = supabase.channel('accesos_qr_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accesos_qr' }, cargar)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [cargar])

  // Más reciente primero (la consulta ya viene ordenada, por seguridad se reordena)
  const ordenados = [...accesos].sort((x, y) => y.fecha_acceso.localeCompare(x.fecha_acceso))
  const visibles = ordenados.slice(0, visibleN)
  const totalEntradas = accesos.filter(a => a.tipo_acceso === 'entrada').length
  const totalSalidas = accesos.length - totalEntradas

  // Agrupación por día de lo que se está mostrando
  const grupos: Record<string, Acceso[]> = {}
  for (const a of visibles) (grupos[fechaColDeISO(a.fecha_acceso)] ||= []).push(a)
  const diasVisibles = Object.keys(grupos).sort((x, y) => y.localeCompare(x))

  // Actividad por hora (sobre todos los accesos del periodo)
  const porHora: Record<number, { e: number; s: number }> = {}
  for (const a of accesos) {
    const c = (porHora[horaColDeISO(a.fecha_acceso)] ||= { e: 0, s: 0 })
    if (a.tipo_acceso === 'entrada') c.e++; else c.s++
  }
  const horasConDatos = Object.keys(porHora).map(Number)
  const horas: number[] = []
  if (horasConDatos.length) {
    const ini = Math.min(...horasConDatos), fin = Math.max(...horasConDatos, ini + 5)
    for (let h = ini; h <= Math.min(23, fin); h++) horas.push(h)
  }
  const maxHora = Math.max(1, ...horas.map(h => (porHora[h]?.e || 0) + (porHora[h]?.s || 0)))
  const etiquetaHora = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`

  const filtrosActivos = (rango !== 'hoy' ? 1 : 0) + (tipoAcceso !== 'todos' ? 1 : 0) + (torre ? 1 : 0)
  const limpiarFiltros = () => { setRango('hoy'); setTipoAcceso('todos'); setTorre(''); setPlaca('') }

  const chip = (activo: boolean) =>
    `px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all
     ${activo ? 'bg-header text-white shadow-sm' : 'bg-surface-2 text-ink-2 hover:bg-surface-3'}`

  return (
    <div className="min-h-dvh bg-app">
      <Sidebar />
      <div className="ml-[var(--rail-w)] pt-[var(--topbar-h)]">

        <main className="w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-4 sm:space-y-5 fade-in">

          {/* ══ ENCABEZADO + BÚSQUEDA ══ */}
          <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-ember">
                <QrCode size={13} aria-hidden /> Control de acceso
              </p>
              <h1 className="mt-1.5 text-2xl sm:text-3xl font-black text-ink tracking-tight leading-none">Accesos QR</h1>
              <p className="mt-2 text-sm text-muted-ink">
                Entradas y salidas de propietarios · <span className="capitalize">{textoPeriodo}</span>
              </p>
            </div>

            <div className="flex items-center gap-2.5 w-full lg:w-auto">
              <div className="relative flex-1 lg:w-[22rem]">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none" aria-hidden />
                <input
                  value={placa}
                  onChange={e => setPlaca(e.target.value.toUpperCase())}
                  placeholder="Buscar por placa…"
                  aria-label="Buscar por placa"
                  className="w-full pl-10 pr-10 py-3 text-sm rounded-2xl border border-line bg-surface text-ink uppercase
                    focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/25 placeholder:normal-case placeholder:text-faint transition-all"
                />
                {placa && (
                  <button onClick={() => setPlaca('')} aria-label="Borrar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted-ink hover:bg-surface-3">
                    <X size={15} />
                  </button>
                )}
              </div>
              <button onClick={() => setFiltrosAbiertos(v => !v)} aria-expanded={filtrosAbiertos} aria-label="Filtros"
                className={`lg:hidden relative shrink-0 w-12 h-12 rounded-2xl border flex items-center justify-center transition-colors
                  ${filtrosAbiertos || filtrosActivos > 0 ? 'bg-header text-white border-header' : 'bg-surface border-line text-ink-2'}`}>
                <SlidersHorizontal size={18} />
                {filtrosActivos > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-brand text-brand-ink text-[11px] font-black flex items-center justify-center ring-2 ring-[var(--color-app)]">{filtrosActivos}</span>
                )}
              </button>
              <button onClick={cargar} aria-label="Actualizar"
                className="shrink-0 w-12 h-12 flex items-center justify-center rounded-2xl border border-line bg-surface text-ink-2 hover:bg-surface-2 active:scale-[0.97] transition-all">
                <RefreshCw size={16} className={isPending ? 'animate-spin' : ''} />
              </button>
            </div>
          </header>

          <div className="flex flex-col lg:flex-row lg:items-start gap-4">

            {/* ══ PANEL IZQUIERDO: filtros + resumen + actividad por hora ══ */}
            <aside aria-label="Filtros y resumen"
              className="lg:w-[21rem] lg:shrink-0 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto space-y-4">

              <section aria-label="Filtros"
                className={`${filtrosAbiertos ? 'block' : 'hidden'} lg:block rounded-2xl border border-line bg-surface p-4 space-y-5 shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)]`}>
                <div>
                  <EtiquetaGrupo>Periodo</EtiquetaGrupo>
                  <div className="flex flex-wrap gap-1.5">
                    {RANGOS.map(r => (
                      <button key={r.v} onClick={() => setRango(r.v)} aria-pressed={rango === r.v} className={chip(rango === r.v)}>{r.label}</button>
                    ))}
                    <button onClick={elegirPersonalizado} aria-pressed={rango === 'personalizado'}
                      className={`${chip(rango === 'personalizado')} flex items-center gap-1.5`}>
                      <CalendarDays size={12} /> Personalizado
                    </button>
                  </div>
                  {rango === 'personalizado' && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-muted-ink mb-1">Desde</label>
                        <input type="date" value={desdeCustom} onChange={e => setDesdeCustom(e.target.value)} max={hastaCustom || hoy}
                          className="w-full px-2.5 py-2 text-xs rounded-lg border border-line focus:outline-none focus:border-brand text-ink-2 bg-surface" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-muted-ink mb-1">Hasta</label>
                        <input type="date" value={hastaCustom} onChange={e => setHastaCustom(e.target.value)} min={desdeCustom} max={hoy}
                          className="w-full px-2.5 py-2 text-xs rounded-lg border border-line focus:outline-none focus:border-brand text-ink-2 bg-surface" />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <EtiquetaGrupo>Tipo de acceso</EtiquetaGrupo>
                  <div role="tablist" aria-label="Tipo de acceso" className="grid grid-cols-3 gap-0.5 bg-surface-2 border border-line rounded-xl p-1">
                    {(['todos', 'entrada', 'salida'] as const).map(t => (
                      <button key={t} role="tab" aria-selected={tipoAcceso === t} onClick={() => setTipoAcceso(t)}
                        className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-bold capitalize transition-all
                          ${tipoAcceso === t
                            ? t === 'entrada' ? 'bg-gradient-to-r from-brand to-brand-2 text-brand-ink shadow-sm'
                              : t === 'salida' ? `bg-gradient-to-r ${GRAD_SALIDA} text-white shadow-sm`
                                : 'bg-header text-white shadow-sm'
                            : 'text-muted-ink hover:text-ink'}`}>
                        {t === 'entrada' && <LogIn size={12} />}
                        {t === 'salida' && <LogOut size={12} />}
                        {t === 'todos' ? 'Todos' : t === 'entrada' ? 'Entradas' : 'Salidas'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <EtiquetaGrupo>Torre</EtiquetaGrupo>
                  <div className="flex flex-wrap gap-1.5">
                    <button onClick={() => setTorre('')} aria-pressed={torre === ''} className={chip(torre === '')}>Todas</button>
                    {TORRES.map(t => (
                      <button key={t} onClick={() => setTorre(t)} aria-pressed={torre === t} className={`${chip(torre === t)} min-w-[2.75rem]`}>T{t}</button>
                    ))}
                  </div>
                </div>

                {(filtrosActivos > 0 || placa) && (
                  <button onClick={limpiarFiltros}
                    className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-line text-xs font-bold text-ink-2 hover:text-red-500 hover:bg-surface-2 transition-colors">
                    <X size={13} /> Limpiar filtros
                  </button>
                )}
              </section>

              {/* Resumen */}
              <section aria-label="Resumen" className="rounded-2xl border border-line bg-surface p-4 shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)]">
                <EtiquetaGrupo>Resumen</EtiquetaGrupo>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-surface-2 py-2.5">
                    <p className="text-2xl font-black text-ink tabular-nums leading-none">{accesos.length}</p>
                    <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-ink">Total</p>
                  </div>
                  <div className="rounded-xl bg-tint-amber py-2.5">
                    <p className="text-2xl font-black text-ember tabular-nums leading-none">{totalEntradas}</p>
                    <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-ink">Entradas</p>
                  </div>
                  <div className="rounded-xl bg-violet-50 py-2.5">
                    <p className="text-2xl font-black text-violet-600 dark:text-violet-300 tabular-nums leading-none">{totalSalidas}</p>
                    <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-ink">Salidas</p>
                  </div>
                </div>
                <div className="mt-3 flex h-1.5 rounded-full bg-surface-3 overflow-hidden" aria-hidden>
                  <span className="h-full bg-gradient-to-r from-brand to-brand-2" style={{ width: accesos.length ? `${(totalEntradas / accesos.length) * 100}%` : '0%' }} />
                  <span className={`h-full bg-gradient-to-r ${GRAD_SALIDA}`} style={{ width: accesos.length ? `${(totalSalidas / accesos.length) * 100}%` : '0%' }} />
                </div>
              </section>

              {/* Actividad por hora */}
              {horas.length > 0 && (
                <section aria-label="Actividad por hora" className="rounded-2xl border border-line bg-surface p-4 shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)]">
                  <EtiquetaGrupo>
                    <span className="inline-flex items-center gap-1.5"><BarChart3 size={12} className="text-ember" aria-hidden /> Actividad por hora</span>
                  </EtiquetaGrupo>
                  <div className="flex items-end gap-1 h-28">
                    {horas.map((h, i) => {
                      const c = porHora[h] || { e: 0, s: 0 }
                      const t = c.e + c.s
                      return (
                        <div key={h} className="flex-1 min-w-0 h-full flex flex-col justify-end gap-1.5"
                          title={`${etiquetaHora(h)}: ${c.e} entradas · ${c.s} salidas`}>
                          <div className="flex-1 flex flex-col justify-end gap-px">
                            {c.s > 0 && <span className={`block w-full rounded-t-sm bg-gradient-to-t ${GRAD_SALIDA}`} style={{ height: `${(c.s / maxHora) * 100}%`, minHeight: 3 }} />}
                            {c.e > 0 && <span className="block w-full rounded-t-sm bg-gradient-to-t from-brand to-brand-2" style={{ height: `${(c.e / maxHora) * 100}%`, minHeight: 3 }} />}
                            {t === 0 && <span className="block w-full h-[2px] bg-surface-3" />}
                          </div>
                          <span className="text-[9px] font-bold text-muted-ink text-center leading-none tabular-nums">
                            {horas.length <= 12 || i % 2 === 0 ? etiquetaHora(h) : '\u00a0'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-3 flex items-center gap-4 text-[11px] font-semibold text-muted-ink">
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-brand" /> Entradas</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#9333ea]" /> Salidas</span>
                  </div>
                </section>
              )}
            </aside>

            {/* ══ LÍNEA DE TIEMPO ══ */}
            <section aria-label="Accesos" className="flex-1 min-w-0 rounded-2xl border border-line bg-surface shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] overflow-hidden">
              <div className="px-4 py-3.5 bg-header flex items-center justify-between gap-3">
                <p className="text-sm font-black text-white">
                  {cargando ? <span className="animate-pulse">Cargando…</span>
                    : accesos.length === 0 ? 'Sin accesos'
                      : `${accesos.length.toLocaleString()} acceso${accesos.length !== 1 ? 's' : ''}`}
                </p>
                <p className="text-[11px] text-white/50">Más reciente primero</p>
              </div>

              {!cargando && accesos.length >= LIMITE_CONSULTA && (
                <p className="m-4 mb-0 text-xs font-semibold text-ember bg-tint-amber border border-tint-amber-line rounded-xl px-3 py-2">
                  Se muestran los {LIMITE_CONSULTA} accesos más recientes del periodo. Acorta el rango para ver los demás.
                </p>
              )}

              {cargando ? (
                <div className="p-4 space-y-3" aria-busy="true">
                  {[1, 2, 3, 4].map(i => (
                    <div key={i} className="flex gap-3 animate-pulse">
                      <div className="w-14 h-10 rounded-lg bg-surface-3" />
                      <div className="flex-1 h-20 rounded-2xl bg-surface-3" />
                    </div>
                  ))}
                </div>
              ) : accesos.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3 px-4 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center">
                    <Inbox size={26} strokeWidth={1.5} className="text-faint" />
                  </div>
                  <p className="text-sm font-bold text-muted-ink">Sin accesos {textoVacio}</p>
                  <p className="text-xs text-faint max-w-xs">
                    {rango === 'hoy' && filtrosActivos === 0 && !placa
                      ? 'Cuando se escanee un QR de propietario en "Accesos" aparecerá aquí'
                      : 'Prueba con otro periodo o cambia los filtros'}
                  </p>
                </div>
              ) : (
                <div className="p-3 sm:p-5">
                  {diasVisibles.map(dia => (
                    <div key={dia}>
                      {(variosDias || diasVisibles.length > 1) && <CabeceraDia fecha={dia} total={grupos[dia].length} esHoy={dia === hoy} />}
                      <ul>{grupos[dia].map(a => <EventoAcceso key={a.id} a={a} />)}</ul>
                    </div>
                  ))}

                  {accesos.length > visibleN && (
                    <button onClick={() => setVisibleN(n => n + POR_PAGINA)}
                      className="mt-2 w-full py-3 rounded-xl border border-line bg-surface text-sm font-bold text-ink-2 hover:bg-surface-2 active:scale-[0.99] transition-all">
                      Mostrar más ({accesos.length - visibleN} restantes)
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </div>
  )
}
