'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useReactToPrint } from 'react-to-print'
import ThermalPrintButton from '@/components/thermal-print-button'
import { createClient } from '@/lib/supabase/client'
import {
  finalizarSalida, getVigilantes, editarRegistro,
  eliminarRegistroAdmin, getRolUsuario
} from './actions'
import { Sidebar } from '@/components/sidebar'
import { useConfig } from '@/lib/config-store'
import { calcularCobro as calcularCobroCfg, textoGracia } from '@/lib/config'
import { usePrefs } from '@/lib/prefs'
import { vigilanteSugerido, type VigilanteTurno } from '@/lib/turnos'
import { reproducir } from '@/lib/sonidos'
import { ReciboPrint } from '@/components/recibo-print'
import RegistroVisitanteModal from '@/components/registro-visitante-modal'
import RegistrarPropietarioModal from '@/components/registrar-propietario-modal'
import { VehiculoIcon } from '@/components/vehiculo-icon'
import {
  Car, LogOut, ChevronLeft, CheckCircle2, AlertCircle,
  X, Pencil, Trash2, Bike, AlertTriangle, Save,
  Clock, Zap, CalendarDays, RotateCcw,
  User, ShieldCheck,
  Search, Copy, Check, Wallet, CarFront, Hourglass, Banknote
} from 'lucide-react'
import { hoyCol, diaColAUTC, fmtFechaTextoCol } from '@/lib/utils'

// ── Helpers de fecha para los totales (día / mes) ──────────────
function mesActualCol(): string {
  return hoyCol().slice(0, 7) // "YYYY-MM"
}
function mesColAUTC(mesYYYYMM: string): { desde: string; hasta: string } {
  const [y, m] = mesYYYYMM.split('-').map(Number)
  const ultimoDia = new Date(y, m, 0).getDate()
  return {
    desde: `${mesYYYYMM}-01T00:00:00-05:00`,
    hasta: `${mesYYYYMM}-${String(ultimoDia).padStart(2, '0')}T23:59:59-05:00`,
  }
}
function labelMes(mesYYYYMM: string): string {
  const d = new Date(mesYYYYMM + '-01T12:00:00')
  const txt = d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

// ── Helpers ───────────────────────────────────────────────────
function formatHora(iso: string) {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
}
function formatFecha(iso: string) {
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })
}
function formatPesos(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function duracionTexto(mins: number) {
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

// ── Paleta compartida con el Sidebar ───────────────────────────
// tinta violeta #1c1630 / #161027 · caléndula #22d3ee → #3b82f6 ·
// texto suave #8a80a6 · superficies #faf8fd / #f4f1f9 · bordes #e8e3f2.
// Carros y motos usan EXACTAMENTE los mismos colores: el tipo se distingue
// por el ícono / la imagen, no por el color.
const BG_PAGINA = '#f4f1f9'

// Estado visual del tiempo: dentro de las horas gratis o cobrando.
function estadoTiempo(total: number) {
  if (total === 0) {
    return { label: 'Tiempo gratis', chip: 'bg-surface-3 text-ink-2 border-line', dot: 'bg-[#8a80a6]' }
  }
  return { label: 'Cobrando', chip: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200', dot: 'bg-emerald-500' }
}

// ── Placa: solo las letras, con el ícono del tipo de vehículo ──
function PlacaTexto({ placa, tipo, grande = false }: { placa: string; tipo?: string | null; grande?: boolean }) {
  const esCarro = tipo?.toLowerCase() === 'carro'
  const electrica = placa === 'ELECTRICA'
  const Icono = esCarro ? CarFront : electrica ? Zap : Bike
  const etiqueta = electrica ? 'Eléctrica' : esCarro ? 'Carro' : 'Moto'
  const texto = electrica ? 'ELÉCTRICA' : placa
  const largo = texto.length > 7
  return (
    <span className={`inline-flex items-center min-w-0 max-w-full ${grande ? 'gap-4' : 'gap-3'}`}>
      <span className={`shrink-0 flex items-center justify-center bg-tint-amber border border-tint-amber-line text-ember
        ${grande ? 'w-16 h-16 rounded-2xl' : 'w-11 h-11 rounded-xl'}`}>
        <Icono size={grande ? 30 : 22} strokeWidth={2.2} aria-hidden />
      </span>
      <span className="min-w-0 text-left">
        <span className={`block font-black text-ink leading-none truncate
          ${grande
            ? (largo ? 'text-2xl tracking-[0.04em]' : 'text-[40px] tracking-[0.08em]')
            : (largo ? 'text-base tracking-[0.03em]' : 'text-xl tracking-[0.08em]')}`}>
          {texto}
        </span>
        <span className={`block font-extrabold uppercase text-muted-ink ${grande ? 'mt-2 text-xs tracking-[0.16em]' : 'mt-1.5 text-[10px] tracking-[0.14em]'}`}>
          {etiqueta}
        </span>
      </span>
    </span>
  )
}

// Avance dentro del bloque vigente: las horas gratis o el bloque de cobro (según la configuración).
function progresoBloque(seg: number, gratis: boolean, graciaSeg: number, bloqueSeg: number) {
  const v = gratis ? (graciaSeg > 0 ? seg / graciaSeg : 1) : ((seg - graciaSeg) % bloqueSeg) / bloqueSeg
  return Math.min(Math.max(v, 0), 1)
}

// Tarjeta oscura con el reloj en vivo del vehículo (detalle).
function TiempoVivo({ entrada, gratis, graciaH, intervaloH }: {
  entrada: string
  gratis: boolean
  graciaH: number
  intervaloH: number
}) {
  const ahora = useAhora()
  const seg = Math.max(0, Math.floor((ahora - new Date(entrada).getTime()) / 1000))
  const graciaSeg = graciaH * 3600
  const bloqueSeg = intervaloH * 3600
  const pct = progresoBloque(seg, gratis, graciaSeg, bloqueSeg)
  const restanteSeg = Math.max(0, gratis ? graciaSeg - seg : bloqueSeg - ((seg - graciaSeg) % bloqueSeg))
  const restante = duracionTexto(Math.ceil(restanteSeg / 60))

  return (
    <div className="relative overflow-hidden rounded-2xl bg-header text-white p-5">
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 w-44 h-44 rounded-full bg-brand/15 blur-3xl" />
      <p className="relative flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">
        <Hourglass size={12} aria-hidden /> Tiempo transcurrido
      </p>
      <p className="relative mt-2.5 font-black tabular-nums leading-none tracking-tight text-[40px] sm:text-[44px]">
        {formatoReloj(seg)}
      </p>
      <div className="relative mt-4 h-1.5 rounded-full bg-white/10 overflow-hidden">
        <span
          className="block h-full rounded-full bg-gradient-to-r from-brand to-brand-2 transition-[width] duration-1000 ease-linear"
          style={{ width: `${pct * 100}%` }}
        />
      </div>
      <p className="relative mt-2.5 text-xs font-semibold text-white/60">
        {gratis ? `Gratis · faltan ${restante} para que empiece el cobro` : `Bloque de ${intervaloH} h en curso · se renueva en ${restante}`}
      </p>
    </div>
  )
}

// Dato suelto del detalle (etiqueta + valor).
function Dato({ icon: Icon, label, value, className = '' }: { icon: any; label: string; value: string; className?: string }) {
  return (
    <div className={`rounded-2xl border border-line-soft bg-surface px-3.5 py-3 min-w-0 ${className}`}>
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-ink leading-none">
        <Icon size={12} className="text-ember shrink-0" aria-hidden /> {label}
      </p>
      <p className="mt-1.5 text-sm font-extrabold text-ink break-words leading-snug">{value}</p>
    </div>
  )
}

// Tarjeta de resumen (KPI) de la parte superior. Todas iguales: mismo estilo y misma altura.
function TileKpi({ etiqueta, valor, sub, acciones }: {
  etiqueta: string
  valor: string
  sub?: string
  acciones?: React.ReactNode
}) {
  return (
    <div className="relative flex flex-col h-full min-h-[7rem] min-w-0 rounded-2xl border border-line bg-surface p-3.5 sm:p-4 text-ink">
      <div className="flex items-start justify-between gap-2 h-7">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink truncate pt-1.5">{etiqueta}</p>
        {acciones && <div className="flex items-center gap-1 shrink-0">{acciones}</div>}
      </div>
      <p className="mt-2 text-xl sm:text-2xl font-black tabular-nums leading-none truncate">{valor}</p>
      <p className="mt-auto pt-2 text-[11px] font-semibold text-muted-ink truncate min-h-[1.1rem]" title={sub}>{sub || '\u00a0'}</p>
    </div>
  )
}

function BotonTile({ onClick, titulo, children }: { onClick: () => void; titulo: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={titulo} aria-label={titulo}
      className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors bg-surface-3 text-ink-2 hover:bg-tint-amber-2">
      {children}
    </button>
  )
}

const inputCls = `w-full px-3 py-3 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:border-gray-400 bg-surface text-gray-900 transition-colors placeholder:text-gray-300`
const selectCls = `w-full px-3 py-3 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:border-gray-400 bg-surface text-gray-900 transition-colors cursor-pointer`
const labelCls = "block text-xs font-bold text-gray-500 uppercase tracking-widest mb-2"

// ── Rango horario personalizado para la tarjeta HOY ─────────────
// Los valores son strings "YYYY-MM-DDTHH:mm" en hora de Colombia (UTC-5).
type RangoHoy = { desde: string; hasta: string }

function rangoAUTC(r: RangoHoy) {
  return { desde: `${r.desde}:00-05:00`, hasta: `${r.hasta}:59.999-05:00` }
}
function fmtRangoPunto(v: string) {
  return new Date(`${v}:00-05:00`).toLocaleString('es-CO', {
    timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  })
}
function diaAnteriorCol(): string {
  return new Date(new Date(hoyCol() + 'T12:00:00Z').getTime() - 86400000).toISOString().slice(0, 10)
}
function esDiaCompleto(r: RangoHoy) {
  return r.desde.slice(0, 10) === r.hasta.slice(0, 10) && r.desde.endsWith('T00:00') && r.hasta.endsWith('T23:59')
}

function ModalRangoHoy({ actual, onAplicar, onClose }: {
  actual: RangoHoy | null
  onAplicar: (r: RangoHoy | null) => void
  onClose: () => void
}) {
  const hoy = hoyCol()
  const [desde, setDesde] = useState(actual?.desde ?? `${hoy}T00:00`)
  const [hasta, setHasta] = useState(actual?.hasta ?? `${hoy}T23:59`)
  const error = !desde || !hasta ? 'Completa las dos fechas' : hasta <= desde ? 'La hora final debe ser posterior a la inicial' : ''

  const diaCompleto = (dia: string) => { setDesde(`${dia}T00:00`); setHasta(`${dia}T23:59`) }
  const campo = "w-full h-11 px-3 text-sm font-semibold rounded-xl border border-line bg-surface text-ink focus:outline-none focus:border-brand-2 focus:ring-2 focus:ring-brand-2/20"

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-sm bg-surface sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
        <div className="bg-header px-5 py-4 flex items-center justify-between">
          <div>
            <h2 className="font-black text-white text-base flex items-center gap-2">
              <CalendarDays size={16} className="text-white/60" /> Filtrar recaudo
            </h2>
            <p className="text-xs text-white/50 mt-0.5">Elige el día o un rango con hora exacta</p>
          </div>
          <button onClick={onClose} className="p-2 text-white/40 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => diaCompleto(hoy)}
              className="h-10 rounded-xl border border-line bg-surface-2 text-xs font-extrabold text-ink-2 hover:bg-tint-amber-2 hover:border-tint-amber-line transition-colors">
              Hoy completo
            </button>
            <button type="button" onClick={() => diaCompleto(diaAnteriorCol())}
              className="h-10 rounded-xl border border-line bg-surface-2 text-xs font-extrabold text-ink-2 hover:bg-tint-amber-2 hover:border-tint-amber-line transition-colors">
              Ayer completo
            </button>
          </div>

          <div>
            <label className={labelCls}>Desde</label>
            <input type="datetime-local" value={desde} onChange={e => setDesde(e.target.value)} className={campo} />
          </div>
          <div>
            <label className={labelCls}>Hasta</label>
            <input type="datetime-local" value={hasta} onChange={e => setHasta(e.target.value)} className={campo} />
          </div>

          {error && <p className="text-xs text-red-500 font-semibold">{error}</p>}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onClick={() => { onAplicar(null); onClose() }}
              className="h-12 rounded-xl border border-line text-sm font-extrabold text-ink-2 hover:bg-surface-2 transition-colors">
              Restablecer
            </button>
            <button type="button" disabled={!!error}
              onClick={() => {
                // Si equivale a "hoy completo", volvemos al modo por defecto
                const r = { desde, hasta }
                onAplicar(esDiaCompleto(r) && desde.slice(0, 10) === hoy ? null : r)
                onClose()
              }}
              className="h-12 rounded-xl bg-gradient-to-r from-brand to-brand-3 text-brand-ink text-sm font-extrabold shadow-[0_10px_20px_-12px_color-mix(in_srgb,var(--color-brand-3)_85%,transparent)] hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
              Aplicar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Totales del día / mes (fusión con lo que era "Resumen") ────
// Visible para todos los roles. Por defecto muestra hoy y el mes en
// curso, con opción de elegir cualquier otro día o mes.
function TotalesPeriodo() {
  const supabase = useRef(createClient()).current
  const [diaFiltro, setDiaFiltro] = useState(hoyCol())
  const [mesFiltro, setMesFiltro] = useState(mesActualCol())
  const [pickerDia, setPickerDia] = useState(false)
  const [pickerMes, setPickerMes] = useState(false)
  const [totalDia, setTotalDia] = useState({ total: 0, count: 0 })
  const [totalMes, setTotalMes] = useState({ total: 0, count: 0 })

  // NOTA: se filtra por fecha_efectiva_pago (no por fecha_salida), que es
  // pagado_en cuando el cobro se resolvió desde "Pagos pendientes", o
  // fecha_salida cuando se pagó de inmediato al salir. Los registros que
  // siguen en estado 'pendiente' tienen fecha_efectiva_pago = NULL, así
  // que quedan excluidos automáticamente: esa plata aún no ha entrado.
  const fetchDia = useCallback(async () => {
    const { desde, hasta } = diaColAUTC(diaFiltro)
    const { data } = await supabase.from('registros').select('valor_cobrado')
      .eq('estado_registro', 'finalizado').eq('estado_pago', 'pagado')
      .gte('fecha_efectiva_pago', desde).lte('fecha_efectiva_pago', hasta)
    setTotalDia({ total: (data || []).reduce((s, r) => s + (r.valor_cobrado || 0), 0), count: data?.length || 0 })
  }, [diaFiltro])

  const fetchMes = useCallback(async () => {
    const { desde, hasta } = mesColAUTC(mesFiltro)
    const { data } = await supabase.from('registros').select('valor_cobrado')
      .eq('estado_registro', 'finalizado').eq('estado_pago', 'pagado')
      .gte('fecha_efectiva_pago', desde).lte('fecha_efectiva_pago', hasta)
    setTotalMes({ total: (data || []).reduce((s, r) => s + (r.valor_cobrado || 0), 0), count: data?.length || 0 })
  }, [mesFiltro])

  useEffect(() => { fetchDia() }, [fetchDia])
  useEffect(() => { fetchMes() }, [fetchMes])

  useEffect(() => {
    const ch = supabase.channel('totales_periodo_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, () => { fetchDia(); fetchMes() })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [fetchDia, fetchMes]) // eslint-disable-line react-hooks/exhaustive-deps

  const diaEsHoy = diaFiltro === hoyCol()
  const mesEsActual = mesFiltro === mesActualCol()

  return (
    <div className="grid grid-cols-2 gap-2">
      {/* Total del día */}
      <div className="rounded-xl bg-strong p-3 min-w-0">
        <div className="flex items-center justify-between gap-1 mb-1.5">
          <span className="text-[9px] font-bold text-white/50 uppercase tracking-wider">Total del día</span>
          <div className="flex items-center gap-1 shrink-0">
            {!diaEsHoy && (
              <button onClick={() => setDiaFiltro(hoyCol())} title="Volver a hoy" className="text-white/40 hover:text-white transition-colors">
                <RotateCcw size={11} />
              </button>
            )}
            <button onClick={() => setPickerDia(v => !v)} title="Elegir día" className="text-white/40 hover:text-white transition-colors">
              <CalendarDays size={12} />
            </button>
          </div>
        </div>
        {pickerDia ? (
          <input type="date" autoFocus value={diaFiltro} max={hoyCol()}
            onChange={e => { if (e.target.value) setDiaFiltro(e.target.value); setPickerDia(false) }}
            onBlur={() => setPickerDia(false)}
            className="w-full text-xs bg-white/10 text-white rounded-lg px-2 py-1.5 border border-white/10 focus:outline-none [color-scheme:dark]" />
        ) : (
          <>
            <p className="text-base sm:text-lg font-black text-white leading-none tabular-nums truncate">{formatPesos(totalDia.total)}</p>
            <p className="text-[10px] text-white/40 mt-1.5 truncate">
              {diaEsHoy ? 'Hoy' : fmtFechaTextoCol(diaFiltro, { day: 'numeric', month: 'short' })} · {totalDia.count} cobro{totalDia.count !== 1 ? 's' : ''}
            </p>
          </>
        )}
      </div>

      {/* Total del mes */}
      <div className="rounded-xl bg-surface border border-gray-200 p-3 min-w-0">
        <div className="flex items-center justify-between gap-1 mb-1.5">
          <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Total del mes</span>
          <div className="flex items-center gap-1 shrink-0">
            {!mesEsActual && (
              <button onClick={() => setMesFiltro(mesActualCol())} title="Volver a este mes" className="text-gray-300 hover:text-gray-700 transition-colors">
                <RotateCcw size={11} />
              </button>
            )}
            <button onClick={() => setPickerMes(v => !v)} title="Elegir mes" className="text-gray-300 hover:text-gray-700 transition-colors">
              <CalendarDays size={12} />
            </button>
          </div>
        </div>
        {pickerMes ? (
          <input type="month" autoFocus value={mesFiltro} max={mesActualCol()}
            onChange={e => { if (e.target.value) setMesFiltro(e.target.value); setPickerMes(false) }}
            onBlur={() => setPickerMes(false)}
            className="w-full text-xs bg-gray-50 text-gray-900 rounded-lg px-2 py-1.5 border border-gray-200 focus:outline-none" />
        ) : (
          <>
            <p className="text-base sm:text-lg font-black text-gray-900 leading-none tabular-nums truncate">{formatPesos(totalMes.total)}</p>
            <p className="text-[10px] text-gray-400 mt-1.5 truncate">
              {mesEsActual ? 'Este mes' : labelMes(mesFiltro)} · {totalMes.count} cobro{totalMes.count !== 1 ? 's' : ''}
            </p>
          </>
        )}
      </div>
    </div>
  )
}

// Reloj HH:MM:SS (con días si pasa de 24h)
function formatoReloj(totalSeg: number) {
  const seg = Math.max(0, totalSeg)
  const d = Math.floor(seg / 86400)
  const h = String(Math.floor((seg % 86400) / 3600)).padStart(2, '0')
  const m = String(Math.floor((seg % 3600) / 60)).padStart(2, '0')
  const s = String(seg % 60).padStart(2, '0')
  return d > 0 ? `${d}d ${h}:${m}:${s}` : `${h}:${m}:${s}`
}

// "Ahora" que se actualiza cada segundo, propio de cada tarjeta, para que el
// reloj corra en tiempo real sin re-renderizar toda la página cada segundo.
function useAhora() {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return ahora
}

// ── Fila del tablero de vehículos adentro ────────────────────
// En PC es una fila de tabla (placa · visita · tiempo · a pagar · salida);
// en celular y tablet se reacomoda en un bloque de tres líneas.
function FilaVehiculo({ v, activa, calcularCobro, onAbrir, onSalida }: {
  v: any
  activa: boolean
  calcularCobro: (entrada: string, tipo: string, placa?: string | null) => { total: number; mins: number }
  onAbrir: () => void
  onSalida: () => void
}) {
  const ahora = useAhora()
  const { total } = calcularCobro(v.fecha_entrada, v.tipo_vehiculo, v.placa)
  const seg = Math.max(0, Math.floor((ahora - new Date(v.fecha_entrada).getTime()) / 1000))
  const cobrando = total > 0

  const esCarro = v.tipo_vehiculo?.toLowerCase() === 'carro'
  const esElectrica = v.placa?.toUpperCase() === 'ELECTRICA'
  const Icono = esCarro ? CarFront : esElectrica ? Zap : Bike
  const placa = v.placa?.toUpperCase() || '—'

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onAbrir}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAbrir() } }}
      aria-label={`Ver detalle de ${placa}`}
      className={`relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 pl-5 pr-4 py-3.5 cursor-pointer outline-none transition-colors
        lg:grid-cols-[12rem_minmax(0,1fr)_9.5rem_7.5rem_6.5rem] lg:gap-x-4
        focus-visible:bg-surface-2 ${activa ? 'bg-tint-amber' : 'hover:bg-surface-2'}`}
    >
      {/* Placa */}
      <div className="col-start-1 row-start-1 lg:col-start-auto lg:row-start-auto">
        <PlacaTexto placa={placa} tipo={v.tipo_vehiculo} />
      </div>

      {/* Visita · tipo · hora de entrada */}
      <div className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:row-start-auto">
        <p className="flex items-center gap-1.5 text-[15px] font-extrabold text-ink leading-tight min-w-0">
          <User size={14} className="shrink-0 text-muted-ink" aria-hidden />
          <span className="truncate">{v.visita_a || 'Sin destino'}</span>
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-[11.5px] font-semibold text-muted-ink min-w-0">
          <Clock size={12} className="shrink-0 text-ember" aria-hidden />
          <span className="truncate">Entró {formatHora(v.fecha_entrada)} · {formatFecha(v.fecha_entrada)}</span>
        </p>
      </div>

      {/* Tiempo en vivo */}
      <div className="col-start-1 row-start-3 min-w-0 lg:col-start-auto lg:row-start-auto">
        <p className={`flex items-center gap-1.5 text-[17px] font-black tabular-nums leading-none ${cobrando ? 'text-brand-3' : 'text-ink'}`}>
          <Clock size={14} className="shrink-0" aria-hidden />
          {formatoReloj(seg)}
        </p>
        <p className="mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-ink">
          {cobrando ? 'Cobrando' : 'Tiempo gratis'}
        </p>
      </div>

      {/* A pagar */}
      <div className="col-start-2 row-start-1 text-right lg:col-start-auto lg:row-start-auto lg:text-left">
        <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-muted-ink leading-none">A pagar</p>
        <p className={`mt-1.5 text-lg lg:text-[17px] font-black tabular-nums leading-none ${cobrando ? 'text-ink' : 'text-muted-ink'}`}>
          {cobrando ? formatPesos(total) : 'Gratis'}
        </p>
      </div>

      {/* Salida directa */}
      <button
        type="button"
        onClick={e => { e.stopPropagation(); onSalida() }}
        className="col-start-2 row-start-3 lg:col-start-auto lg:row-start-auto inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl
          border-2 border-brand/70 bg-surface text-ink text-xs font-black hover:bg-tint-amber hover:border-brand
          active:scale-[0.97] transition-all focus-visible:outline-2 focus-visible:outline-brand"
      >
        <LogOut size={14} className="text-ember" aria-hidden /> Salida
      </button>
    </div>
  )
}

// ── Modal salida ──────────────────────────────────────────────
function ModalSalida({ placa, total, vigilantes, onConfirm, onClose }: {
  placa: string
  total: number
  vigilantes: VigilanteTurno[]
  onConfirm: (estado: 'pagado' | 'pendiente', vigilanteId?: string, motivo?: string) => void
  onClose: () => void
}) {
  const [opcion, setOpcion] = useState<'pagado' | 'pendiente' | null>(null)
  const prefs = usePrefs()
  const [motivo, setMotivo] = useState('')
  // Los tres vigilantes comparten usuario: se sugiere el que está de turno (o el que se fijó en este equipo)
  const [vigilanteId, setVigilanteId] = useState(() => vigilanteSugerido(vigilantes, prefs.vigilanteDefecto))
  const [loading, setLoading] = useState(false)

  const puedeConfirmar = !!opcion && !!vigilanteId && (opcion !== 'pendiente' || motivo.trim().length > 0)

  const handleConfirm = async () => {
    if (!puedeConfirmar) return
    setLoading(true)
    await onConfirm(opcion!, vigilanteId, motivo.trim() || undefined)
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-surface sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
        {/* Cabecera */}
        <div className="bg-header px-5 pt-5 pb-4 flex items-center justify-between">
          <div>
            <h2 className="font-black text-white text-base flex items-center gap-2">
              <LogOut size={16} className="text-white/60" /> Registrar salida
            </h2>
            <p className="text-xs text-white/40 mt-0.5">
              Placa <span className="font-black text-white tracking-wider">{placa}</span>
              {total > 0 && <> · <span className="font-black text-emerald-400">{formatPesos(total)}</span></>}
              {total === 0 && <> · <span className="text-emerald-400 font-semibold">Sin cobro</span></>}
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-white/40 hover:text-white transition-colors rounded-lg hover:bg-white/10">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-5 space-y-4">
          {/* Vigilante salida */}
          <div>
            <label className={labelCls}>
              Vigilante que registra salida <span className="text-red-400">*</span>
            </label>
            <select
              value={vigilanteId}
              onChange={e => setVigilanteId(e.target.value)}
              className={`${selectCls} font-semibold
                ${!vigilanteId ? 'border-red-200 bg-red-50 text-gray-400' : 'border-emerald-300'}`}
            >
              <option value="">— Selecciona tu nombre —</option>
              {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
            {!vigilanteId && (
              <p className="text-xs text-red-500 font-medium mt-1.5 ml-1">Obligatorio</p>
            )}
          </div>

          {/* Estado de pago */}
          <div>
            <label className={labelCls}>¿Cómo quedó el pago? <span className="text-red-400">*</span></label>
            <div className="grid grid-cols-2 gap-2">
              {(['pagado', 'pendiente'] as const).map(op => (
                <button key={op} onClick={() => setOpcion(op)} type="button"
                  className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all
                    ${opcion === op
                      ? op === 'pagado'
                        ? 'border-emerald-400 bg-emerald-50'
                        : 'border-amber-400 bg-amber-50'
                      : 'border-gray-100 bg-surface hover:border-gray-200'}`}>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center
                    ${opcion === op
                      ? op === 'pagado' ? 'bg-emerald-100' : 'bg-amber-100'
                      : 'bg-gray-100'}`}>
                    {op === 'pagado'
                      ? <CheckCircle2 size={22} className={opcion === op ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-300'} />
                      : <AlertCircle size={22} className={opcion === op ? 'text-amber-600 dark:text-amber-400' : 'text-gray-300'} />}
                  </div>
                  <p className={`font-bold text-sm ${opcion === op
                    ? op === 'pagado' ? 'text-emerald-800 dark:text-emerald-200' : 'text-amber-800 dark:text-amber-200'
                    : 'text-gray-400'}`}>
                    {op === 'pagado' ? 'Pagó' : 'Pendiente'}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {opcion === 'pendiente' && (
            <div>
              <label className={labelCls}>Motivo <span className="text-red-400">*</span></label>
              <textarea
                value={motivo}
                onChange={e => setMotivo(e.target.value)}
                placeholder="Ej: Residente avaló la deuda, se cobra el viernes..."
                rows={2} autoFocus
                className="w-full px-3 py-3 text-sm rounded-xl border border-amber-200 focus:outline-none focus:border-amber-400 bg-amber-50 text-gray-900 placeholder:text-amber-300 resize-none transition-colors"
              />
              {prefs.motivos.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {prefs.motivos.map(m => (
                    <button key={m} type="button"
                      onClick={() => setMotivo(motivo.trim() ? (motivo.includes(m) ? motivo : `${motivo.trim()}. ${m}`) : m)}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white text-[11px] font-bold text-amber-700 hover:bg-amber-100 active:scale-95 transition-all">
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            onClick={handleConfirm}
            disabled={!puedeConfirmar || loading}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black
              shadow-[0_12px_24px_-12px_color-mix(in_srgb,var(--color-brand-2)_85%,transparent)] hover:brightness-105
              active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none
              flex items-center justify-center gap-2"
          >
            {loading
              ? <><div className="w-4 h-4 border-2 border-brand-ink/30 border-t-brand-ink rounded-full animate-spin" />Procesando...</>
              : <><CheckCircle2 size={16} />Confirmar salida</>}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Modal editar (solo admin) ─────────────────────────────────
function ModalEditar({ registro, vigilantes, onGuardar, onClose }: {
  registro: any
  vigilantes: { id: string; nombre: string }[]
  onGuardar: (campos: any) => Promise<void>
  onClose: () => void
}) {
  const [placa, setPlaca] = useState(registro.placa?.toUpperCase() || '')
  const [tipoVehiculo, setTipoVehiculo] = useState(registro.tipo_vehiculo || 'carro')
  const [visitaA, setVisitaA] = useState(registro.visita_a || '')
  const [celular, setCelular] = useState(registro.celular || '')
  const [vigilanteId, setVigilanteId] = useState(registro.vigilante_entrada_id || '')
  const [notas, setNotas] = useState(registro.notas_internas || '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleGuardar = async () => {
    setLoading(true); setError('')
    try {
      await onGuardar({ placa, tipo_vehiculo: tipoVehiculo, visita_a: visitaA, celular, vigilante_entrada_id: vigilanteId || null, notas_internas: notas })
    } catch (e: any) { setError(e.message) }
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-surface sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100 sticky top-0 bg-surface z-10">
          <div>
            <h2 className="font-bold text-gray-900 flex items-center gap-2">
              <Pencil size={15} className="text-gray-400" /> Editar registro
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">Solo la administradora puede hacer cambios</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-xl hover:bg-gray-50 transition-colors"><X size={18} /></button>
        </div>
        <div className="px-5 py-5 space-y-4">
          <div>
            <label className={labelCls}>Placa</label>
            <input value={placa} onChange={e => setPlaca(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
              placeholder="ABC-123" maxLength={9}
              className={`${inputCls} uppercase font-black tracking-widest text-xl`} />
          </div>
          <div>
            <label className={labelCls}>Tipo de vehículo</label>
            <div className="grid grid-cols-2 gap-2">
              {(['carro', 'moto'] as const).map(tipo => (
                <button key={tipo} type="button" onClick={() => setTipoVehiculo(tipo)}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-bold text-sm transition-all capitalize
                    ${tipoVehiculo === tipo ? 'border-header bg-header text-white' : 'border-gray-200 bg-surface text-gray-400 hover:border-gray-300'}`}>
                  <VehiculoIcon tipo={tipo} size="xs" /> {tipo}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelCls}>Visita a</label>
            <input value={visitaA} onChange={e => setVisitaA(e.target.value)} placeholder="T7 Apto 302 - José..." className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Celular <span className="text-gray-300 font-normal normal-case">(opc.)</span></label>
            <input value={celular} onChange={e => setCelular(e.target.value)} placeholder="300 000 0000" type="tel" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Vigilante de entrada</label>
            <select value={vigilanteId} onChange={e => setVigilanteId(e.target.value)} className={selectCls}>
              <option value="">Sin asignar</option>
              {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Notas internas <span className="text-gray-300 font-normal normal-case">(opc.)</span></label>
            <textarea value={notas} onChange={e => setNotas(e.target.value)}
              placeholder="Ej: Error del sistema, registro corregido..."
              rows={2}
              className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 bg-surface text-gray-900 placeholder:text-gray-300 resize-none transition-colors" />
          </div>
          {error && (
            <div className="flex items-center gap-2 px-3 py-2.5 bg-red-50 border border-red-100 rounded-xl">
              <AlertTriangle size={13} className="text-red-400 shrink-0" />
              <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} disabled={loading}
              className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50">
              Cancelar
            </button>
            <button onClick={handleGuardar} disabled={loading}
              className="flex-1 py-3 rounded-xl bg-gradient-to-r from-brand to-brand-2 text-brand-ink text-sm font-black hover:brightness-105 transition-all disabled:opacity-60 flex items-center justify-center gap-2">
              {loading
                ? <><div className="w-4 h-4 border-2 border-brand-ink/30 border-t-brand-ink rounded-full animate-spin" />Guardando...</>
                : <><Save size={14} />Guardar</>}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Modal eliminar ────────────────────────────────────────────
function ModalEliminar({ registro, onConfirmar, onClose, cargando }: {
  registro: any
  onConfirmar: () => void
  onClose: () => void
  cargando: boolean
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
            <p className="font-bold text-red-800 dark:text-red-200">Eliminar registro</p>
            <p className="text-xs text-red-500 mt-0.5">Esta acción no se puede deshacer</p>
          </div>
          <button onClick={onClose} className="ml-auto p-1.5 text-red-300 hover:text-red-600 rounded-lg transition-colors"><X size={16} /></button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <div className="bg-gray-50 rounded-xl p-4 space-y-2">
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Recibo</span>
              <span className="font-mono font-bold text-gray-800">#{registro.numero_recibo}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Placa</span>
              <span className="font-black text-gray-900 tracking-wider">{registro.placa?.toUpperCase() || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Entrada</span>
              <span className="text-xs text-gray-600">{formatFecha(registro.fecha_entrada)} {formatHora(registro.fecha_entrada)}</span>
            </div>
          </div>
          <div className="flex items-start gap-2 px-1">
            <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
            <p className="text-xs text-gray-500">El registro quedará en el <span className="font-semibold text-gray-700">historial de auditoría</span>.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} disabled={cargando}
              className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50">
              Cancelar
            </button>
            <button onClick={onConfirmar} disabled={cargando}
              className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
              {cargando
                ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Eliminando...</>
                : <><Trash2 size={14} />Sí, eliminar</>}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Panel post-salida ─────────────────────────────────────────
function PanelReciboListo({ registro, total, vigilanteEntrada, vigilanteSalida, config, onFallback, onCerrar }: {
  registro: any
  total: number
  vigilanteEntrada?: string
  vigilanteSalida?: string
  config: any
  onFallback: () => void
  onCerrar: () => void
}) {
  const cfgRecibo = useConfig()
  const pagado = registro.estado_pago !== 'pendiente'
  return (
    <div className="p-4 sm:p-6 max-w-md mx-auto w-full space-y-4 fade-in">
      {/* Check grande */}
      <div className={`rounded-2xl p-5 flex items-center gap-4
        ${pagado ? 'bg-emerald-500' : 'bg-amber-500'}`}>
        <div className="w-14 h-14 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
          <CheckCircle2 size={30} className="text-white" />
        </div>
        <div>
          <p className="font-black text-white text-lg leading-none">¡Salida registrada!</p>
          <p className="text-white/70 text-sm mt-1">
            <span className="font-black text-white tracking-widest">{registro.placa?.toUpperCase()}</span>
            {' · '}Recibo <span className="font-mono font-bold text-white">#{registro.numero_recibo}</span>
          </p>
        </div>
      </div>

      {/* Detalle de tiempos, vigilantes y total — una sola tarjeta boleta */}
      <div className="bg-surface rounded-2xl border border-gray-100 overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-gray-50">
          <div className="p-4">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Entrada</p>
            <p className="font-bold text-gray-900 text-sm">{formatHora(registro.fecha_entrada)}</p>
            <p className="text-xs text-gray-400">{formatFecha(registro.fecha_entrada)}</p>
          </div>
          <div className="p-4">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Salida</p>
            <p className="font-bold text-gray-900 text-sm">{formatHora(registro.fecha_salida)}</p>
            <p className="text-xs text-gray-400">{formatFecha(registro.fecha_salida)}</p>
          </div>
        </div>
        {(vigilanteEntrada || vigilanteSalida) && (
          <div className="grid grid-cols-2 divide-x divide-gray-50 border-t border-gray-50">
            {vigilanteEntrada && (
              <div className="p-4">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Vig. entrada</p>
                <p className="font-semibold text-gray-900 text-sm truncate">{vigilanteEntrada}</p>
              </div>
            )}
            {vigilanteSalida && (
              <div className="p-4">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Vig. salida</p>
                <p className="font-semibold text-gray-900 text-sm truncate">{vigilanteSalida}</p>
              </div>
            )}
          </div>
        )}

        {/* Borde perforado estilo boleto */}
        <div className="relative mx-5 border-t border-dashed border-gray-200">
          <div className="absolute -left-[34px] -top-[9px] w-4 h-4 rounded-full bg-app border border-gray-100" />
          <div className="absolute -right-[34px] -top-[9px] w-4 h-4 rounded-full bg-app border border-gray-100" />
        </div>

        {/* Total cobrado — resaltado en color de acento, no en caja oscura */}
        <div className={`p-5 flex items-center justify-between ${pagado ? 'bg-emerald-50/40' : 'bg-amber-50/40'}`}>
          <div>
            <p className={`text-xs uppercase tracking-wider mb-1 ${pagado ? 'text-emerald-600/70' : 'text-amber-600/70'}`}>Total cobrado</p>
            <p className={`text-3xl font-black ${pagado ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>{formatPesos(total)}</p>
            {total === 0 && <p className="text-xs text-gray-400 mt-0.5">{cfgRecibo.electricas_gratis && registro.placa?.toUpperCase() === 'ELECTRICA' ? 'Vehículo eléctrico — sin cobro' : `Menos de ${textoGracia(cfgRecibo.horas_gracia)} — sin cobro`}</p>}
          </div>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black
            ${pagado ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'}`}>
            {pagado ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
            {pagado ? 'Pagado' : 'Pendiente'}
          </span>
        </div>
      </div>


      {registro.motivo_pendiente && (
        <div className="flex items-start gap-2 px-4 py-3 bg-amber-50 border border-amber-100 rounded-xl">
          <AlertCircle size={14} className="text-amber-500 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-700 dark:text-amber-300">{registro.motivo_pendiente}</p>
        </div>
      )}

      {/* Imprimir */}
      <ThermalPrintButton
          autoImprimir={cfgRecibo.impresion.auto_imprimir_salida}
        datos={{
          placa: registro.placa || '',
          tipo_vehiculo: registro.tipo_vehiculo || '',
          visita_a: registro.visita_a,
          fecha_entrada: registro.fecha_entrada,
          fecha_salida: registro.fecha_salida,
          numero_recibo: registro.numero_recibo,
          total,
          estado_pago: registro.estado_pago,
          motivo_pendiente: registro.motivo_pendiente,
          vigilanteEntrada,
          vigilanteSalida,
          nombre_condominio: config?.nombre_condominio,
          nombre_linea2: config?.nombre_linea2,
          nit: config?.nit,
          direccion: config?.direccion,
          email_contacto: config?.email_contacto,
        }}
        onFallback={onFallback}
      />

      <button onClick={onCerrar}
        className="w-full py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
        Cerrar
      </button>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════
export default function VisitantesPage() {
  const [visitantes, setVisitantes] = useState<any[]>([])
  const [seleccionado, setSeleccionado] = useState<any>(null)
  const [config, setConfig] = useState<any>(null)
  const [modalSalida, setModalSalida] = useState(false)
  const [modalEditar, setModalEditar] = useState(false)
  const [modalEliminar, setModalEliminar] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [errorAccion, setErrorAccion] = useState('')
  const [panelAbierto, setPanelAbierto] = useState(false) // panel lateral de detalle / recibo
  const [vigilantes, setVigilantes] = useState<VigilanteTurno[]>([])
  const [esAdmin, setEsAdmin] = useState(false)
  const [tick, setTick] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [totales, setTotales] = useState<{ hoy: number; mes: number }>({ hoy: 0, mes: 0 })
  // Filtros de las tarjetas HOY / MES (por defecto: hoy y el mes en curso)
  // null = hoy completo (por defecto); si no, rango personalizado con hora
  const [rangoHoy, setRangoHoy] = useState<RangoHoy | null>(null)
  const [modalRango, setModalRango] = useState(false)
  const [mesFiltro, setMesFiltro] = useState(mesActualCol())
  const inputMesRef = useRef<HTMLInputElement>(null)

  // Búsqueda y filtro por tipo en la lista de vehículos activos
  const [busqueda, setBusqueda] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'carro' | 'moto'>('todos')

  // Copiar recibo al portapapeles (detalle del vehículo activo)
  const [copiado, setCopiado] = useState(false)

  // Post-salida
  const [registroFinalizado, setRegistroFinalizado] = useState<any>(null)
  const [totalFinalizado, setTotalFinalizado] = useState(0)
  const [vigEntradaNombre, setVigEntradaNombre] = useState<string | undefined>()
  const [vigSalidaNombre, setVigSalidaNombre] = useState<string | undefined>()

  const componentRef = useRef<HTMLDivElement>(null)
  const supabase = useRef(createClient()).current

  // Tick cada 30s para actualizar tiempos/cobros
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 30000)
    return () => clearInterval(t)
  }, [])

  // Init
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return
      const [{ data: cfg }, vigs, rol] = await Promise.all([
        supabase.from('configuracion').select('*').single(),
        getVigilantes(),
        getRolUsuario(),
      ])
      if (cfg) setConfig(cfg)
      setVigilantes(vigs)
      setEsAdmin(rol === 'admin')
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch + realtime
  useEffect(() => {
    const fetchV = async () => {
      const { data } = await supabase
        .from('registros').select('*')
        .eq('estado_registro', 'activo')
        .order('fecha_entrada', { ascending: false })
      if (data) setVisitantes(data)
    }
    fetchV()
    const ch = supabase.channel(`visitantes_rt_${refreshKey}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, () => {
        fetchV()
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Totales recaudados del día y del mes elegidos (mismo criterio de siempre:
  // registros finalizados, filtrados por fecha_salida en horario de Colombia)
  useEffect(() => {
    const fetchTotales = async () => {
      const dia = rangoHoy ? rangoAUTC(rangoHoy) : diaColAUTC(hoyCol())
      const mes = mesColAUTC(mesFiltro)
      const suma = (rows: any[] | null) => (rows || []).reduce((t, r) => t + (r.valor_cobrado || 0), 0)
      const [d, m] = await Promise.all([
        supabase.from('registros').select('valor_cobrado')
          .eq('estado_registro', 'finalizado')
          .gte('fecha_salida', dia.desde).lte('fecha_salida', dia.hasta),
        supabase.from('registros').select('valor_cobrado')
          .eq('estado_registro', 'finalizado')
          .gte('fecha_salida', mes.desde).lte('fecha_salida', mes.hasta),
      ])
      setTotales({ hoy: suma(d.data), mes: suma(m.data) })
    }
    fetchTotales()
    const ch = supabase.channel(`totales_rt_${refreshKey}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, fetchTotales)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [rangoHoy, mesFiltro, refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Reglas de cobro configurables (Configuración → Tarifas): horas gratis, bloque, tope, redondeo…
  const cfgApp = useConfig()
  // El admin puede todo; el vigilante solo lo que el admin activó en Configuración → Permisos
  const puedeEditar = esAdmin || cfgApp.permisos.editar_registros
  const puedeEliminar = esAdmin || cfgApp.permisos.eliminar_registros
  const calcularCobro = (entrada: string, tipo: string, placa?: string | null) =>
    calcularCobroCfg(cfgApp, entrada, tipo, placa)

  // Lista filtrada por texto de búsqueda (placa) y tipo de vehículo
  const visitantesFiltrados = visitantes.filter(v => {
    if (filtroTipo !== 'todos' && v.tipo_vehiculo?.toLowerCase() !== filtroTipo) return false
    if (busqueda.trim() && !v.placa?.toLowerCase().includes(busqueda.trim().toLowerCase())) return false
    return true
  })
  const totalCarros = visitantes.filter(v => v.tipo_vehiculo?.toLowerCase() === 'carro').length
  const totalMotos = visitantes.filter(v => v.tipo_vehiculo?.toLowerCase() === 'moto').length

  // Copia un resumen del recibo activo al portapapeles
  const copiarRecibo = async () => {
    if (!seleccionado) return
    const { total, mins } = calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo, seleccionado.placa)
    const texto = [
      `Recibo #${seleccionado.numero_recibo}`,
      `Placa: ${seleccionado.placa?.toUpperCase()}`,
      `Tipo: ${seleccionado.tipo_vehiculo}`,
      seleccionado.visita_a ? `Visita a: ${seleccionado.visita_a}` : null,
      `Entrada: ${formatHora(seleccionado.fecha_entrada)} · ${formatFecha(seleccionado.fecha_entrada)}`,
      `Tiempo transcurrido: ${duracionTexto(mins)}`,
      `A cobrar ahora: ${formatPesos(total)}`,
    ].filter(Boolean).join('\n')
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1600)
    } catch {
      // Portapapeles no disponible (permiso denegado, navegador viejo, etc). Silencioso.
    }
  }

  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Recibo_${registroFinalizado?.placa || seleccionado?.placa || ''}`,
  })

  const handleConfirmarSalida = async (
    estadoPago: 'pagado' | 'pendiente',
    vigilanteId?: string,
    motivoPendiente?: string
  ) => {
    if (!seleccionado) return
    try {
      const { total } = calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo, seleccionado.placa)
      const registroActualizado = await finalizarSalida(seleccionado.id, total, estadoPago, motivoPendiente, vigilanteId)
      const nombreEntrada = seleccionado.vigilante_entrada_id
        ? vigilantes.find(v => v.id === seleccionado.vigilante_entrada_id)?.nombre : undefined
      const nombreSalida = vigilanteId
        ? vigilantes.find(v => v.id === vigilanteId)?.nombre : undefined
      setRegistroFinalizado(registroActualizado)
      setTotalFinalizado(total)
      setVigEntradaNombre(nombreEntrada)
      setVigSalidaNombre(nombreSalida)
      setVisitantes(prev => prev.filter(v => v.id !== seleccionado.id))
      setSeleccionado(null)
      setModalSalida(false)
      setPanelAbierto(true) // muestra el recibo
      reproducir('ok')
    } catch (e: any) {
      reproducir('error')
      setErrorAccion(e?.message || 'Error al procesar la salida.')
      setModalSalida(false)
      setPanelAbierto(true) // para que el error se vea en el detalle
    }
  }

  const handleGuardarEdicion = async (campos: any) => {
    if (!seleccionado) return
    const { ok, error } = await editarRegistro(seleccionado.id, campos)
    if (!ok) throw new Error(error)
    const actualizado = { ...seleccionado, ...campos, placa: campos.placa?.toUpperCase() || seleccionado.placa }
    setSeleccionado(actualizado)
    setVisitantes(prev => prev.map(v => v.id === seleccionado.id ? actualizado : v))
    setModalEditar(false)
  }

  const handleEliminar = async () => {
    if (!seleccionado) return
    setEliminando(true); setErrorAccion('')
    const { ok, error } = await eliminarRegistroAdmin(seleccionado.id)
    if (!ok) { setErrorAccion(error || 'Error al eliminar'); setEliminando(false); return }
    setVisitantes(prev => prev.filter(v => v.id !== seleccionado.id))
    setSeleccionado(null)
    setPanelAbierto(false)
    setModalEliminar(false)
    setEliminando(false)
  }

  const seleccionar = (v: any) => {
    setRegistroFinalizado(null)
    setSeleccionado(v)
    setPanelAbierto(true)
    setErrorAccion('')
  }
  // Botón "Salida" de la fila: abre directo el modal de salida, sin abrir el panel
  const salidaRapida = (v: any) => {
    setRegistroFinalizado(null)
    setSeleccionado(v)
    setErrorAccion('')
    setModalSalida(true)
  }
  const volver = () => {
    setSeleccionado(null)
    setRegistroFinalizado(null)
    setPanelAbierto(false)
  }

  const mostrarPanelRecibo = !!registroFinalizado
  const mostrarDetalle = !mostrarPanelRecibo && !!seleccionado

  // Datos derivados del vehículo seleccionado, usados en el detalle
  // (anillo de tiempo, estado por color, desglose de la tarifa)
  const cobroActivo = seleccionado
    ? calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo, seleccionado.placa)
    : { total: 0, mins: 0, bloques: 0, tarifa: 0, exento: false, conTope: false }
  const bloquesActivo = (cobroActivo as any).bloques as number
  const tarifaActivo = (cobroActivo as any).tarifa as number
  const estadoActivo = estadoTiempo(cobroActivo.total)

  // Resumen de lo que hay adentro (se recalcula con el tick de 30 s)
  const cobros = visitantes.map(v => calcularCobro(v.fecha_entrada, v.tipo_vehiculo, v.placa).total)
  const porCobrar = cobros.reduce((t, n) => t + n, 0)
  const cobrandoN = cobros.filter(n => n > 0).length

  // Textos de las tarjetas de recaudo (Hoy / Mes)
  const etiquetaHoy = !rangoHoy ? 'Recaudo hoy' : esDiaCompleto(rangoHoy)
    ? `Recaudo ${fmtFechaTextoCol(rangoHoy.desde.slice(0, 10), { day: 'numeric', month: 'short' })}`
    : 'Recaudo en rango'
  const subHoy = rangoHoy && !esDiaCompleto(rangoHoy) ? `${fmtRangoPunto(rangoHoy.desde)} → ${fmtRangoPunto(rangoHoy.hasta)}` : 'Cobros del día'
  const mesEsActual = mesFiltro === mesActualCol()
  const etiquetaMes = mesEsActual ? 'Recaudo del mes' : `Recaudo ${labelMes(mesFiltro).replace(' de ', ' ')}`

  // Panel lateral: solo se muestra si hay algo que mostrar
  const panelVisible = panelAbierto && (mostrarPanelRecibo || mostrarDetalle)

  // Con el panel abierto: Escape lo cierra y la página de atrás no se desplaza
  useEffect(() => {
    if (!panelVisible) return
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modalSalida && !modalEditar && !modalEliminar) volver()
    }
    document.addEventListener('keydown', alTecla)
    return () => {
      document.body.style.overflow = previo
      document.removeEventListener('keydown', alTecla)
    }
  }, [panelVisible, modalSalida, modalEditar, modalEliminar]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <style>{`
        @media screen { .print-only { display: none !important; } }
        @media print {
          body * { visibility: hidden; }
          .print-only, .print-only * { visibility: visible; }
          .print-only { position: absolute; left: 0; top: 0; width: 100%; }
        }
      `}</style>

      <div className="min-h-dvh bg-app">
        <Sidebar />
        <div className="ml-[var(--rail-w)] pt-[var(--topbar-h)]">
          <main className="w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-32 lg:pb-10 space-y-4 sm:space-y-5">

            {/* ══ ENCABEZADO ══ */}
            <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-ember">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-3 opacity-60" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-3" />
                  </span>
                  En vivo
                </p>
                <h1 className="mt-1.5 text-2xl sm:text-3xl font-black text-ink tracking-tight leading-none">Vehículos adentro</h1>
                <p className="mt-2 text-sm text-muted-ink">
                  {visitantes.length} {visitantes.length === 1 ? 'vehículo' : 'vehículos'} ahora · {totalCarros} {totalCarros === 1 ? 'carro' : 'carros'} · {totalMotos} {totalMotos === 1 ? 'moto' : 'motos'}
                  {(cfgApp.capacidad.cupos_carros || cfgApp.capacidad.cupos_motos) && (
                    <span className="text-faint">
                      {' · '}cupos:{' '}
                      {cfgApp.capacidad.cupos_carros ? <span className={totalCarros >= cfgApp.capacidad.cupos_carros ? 'font-bold text-red-500' : ''}>carros {totalCarros}/{cfgApp.capacidad.cupos_carros}</span> : null}
                      {cfgApp.capacidad.cupos_carros && cfgApp.capacidad.cupos_motos ? ' · ' : null}
                      {cfgApp.capacidad.cupos_motos ? <span className={totalMotos >= cfgApp.capacidad.cupos_motos ? 'font-bold text-red-500' : ''}>motos {totalMotos}/{cfgApp.capacidad.cupos_motos}</span> : null}
                    </span>
                  )}
                </p>
              </div>

              {/* Registrar: barra fija abajo en celular/tablet, botones en el encabezado en PC */}
              <div className="fixed bottom-0 left-0 right-0 md:left-[var(--rail-w)] z-30 grid grid-cols-2 gap-2.5 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]
                bg-app/90 backdrop-blur-md border-t border-line
                lg:static lg:z-auto lg:w-[22rem] lg:p-0 lg:bg-transparent lg:backdrop-blur-none lg:border-0">
                <RegistrarPropietarioModal onSuccess={() => setRefreshKey(k => k + 1)} />
                <RegistroVisitanteModal onSuccess={() => setRefreshKey(k => k + 1)} />
              </div>
            </header>

            {/* ══ RESUMEN ══ */}
            <section aria-label="Resumen" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              <TileKpi
                etiqueta={etiquetaHoy}
                valor={formatPesos(totales.hoy)}
                sub={subHoy}
                acciones={<>
                  {rangoHoy && (
                    <BotonTile onClick={() => setRangoHoy(null)} titulo="Volver a hoy"><RotateCcw size={13} /></BotonTile>
                  )}
                  <BotonTile onClick={() => setModalRango(true)} titulo="Elegir día u horario"><CalendarDays size={13} /></BotonTile>
                </>}
              />
              <TileKpi
                etiqueta={etiquetaMes}
                valor={formatPesos(totales.mes)}
                sub={mesEsActual ? 'Acumulado del mes' : 'Mes seleccionado'}
                acciones={<>
                  {!mesEsActual && (
                    <BotonTile onClick={() => setMesFiltro(mesActualCol())} titulo="Volver a este mes"><RotateCcw size={13} /></BotonTile>
                  )}
                  <BotonTile
                    onClick={() => { const el = inputMesRef.current; try { el?.showPicker() } catch { el?.click() } }}
                    titulo="Elegir mes"
                  ><CalendarDays size={13} /></BotonTile>
                  <input ref={inputMesRef} type="month" tabIndex={-1} aria-hidden value={mesFiltro} max={mesActualCol()}
                    onChange={e => { if (e.target.value) setMesFiltro(e.target.value) }}
                    className="absolute right-3 bottom-3 w-0 h-0 opacity-0 pointer-events-none" />
                </>}
              />
              <TileKpi
                etiqueta="Adentro ahora"
                valor={String(visitantes.length)}
                sub={`${totalCarros} ${totalCarros === 1 ? 'carro' : 'carros'} · ${totalMotos} ${totalMotos === 1 ? 'moto' : 'motos'}`}
                acciones={<span className="w-7 h-7 rounded-lg bg-surface-3 text-ink-2 flex items-center justify-center"><Car size={14} aria-hidden /></span>}
              />
              <TileKpi
                etiqueta="Por cobrar ahora"
                valor={formatPesos(porCobrar)}
                sub={`${cobrandoN} cobrando · ${visitantes.length - cobrandoN} gratis`}
                acciones={<span className="w-7 h-7 rounded-lg bg-surface-3 text-ink-2 flex items-center justify-center"><Banknote size={14} aria-hidden /></span>}
              />
            </section>
            {modalRango && (
              <ModalRangoHoy actual={rangoHoy} onAplicar={setRangoHoy} onClose={() => setModalRango(false)} />
            )}

            {/* ══ BÚSQUEDA Y FILTRO (se queda fija al desplazar) ══ */}
            <div className="sticky top-[var(--topbar-h)] z-20 -mx-3 sm:-mx-5 lg:-mx-8 px-3 sm:px-5 lg:px-8 py-2.5 bg-app/90 backdrop-blur-md">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none" aria-hidden />
                  <input
                    value={busqueda}
                    onChange={e => setBusqueda(e.target.value)}
                    placeholder="Buscar por placa…"
                    aria-label="Buscar por placa"
                    className="w-full pl-10 pr-3 py-3 text-sm rounded-2xl border border-line bg-surface text-ink
                      focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/25 placeholder:text-faint transition-all"
                  />
                </div>
                <div role="tablist" aria-label="Filtrar por tipo" className="grid grid-cols-3 gap-0.5 bg-surface border border-line rounded-2xl p-1 shrink-0 sm:w-[19rem]">
                  {([
                    { v: 'todos', label: `Todos · ${visitantes.length}` },
                    { v: 'carro', label: `Carros · ${totalCarros}` },
                    { v: 'moto', label: `Motos · ${totalMotos}` },
                  ] as const).map(op => (
                    <button
                      key={op.v}
                      role="tab"
                      aria-selected={filtroTipo === op.v}
                      onClick={() => setFiltroTipo(op.v)}
                      className={`px-2 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all
                        ${filtroTipo === op.v ? 'bg-header text-white shadow-sm' : 'text-muted-ink hover:text-ink'}`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ══ TABLERO DE VEHÍCULOS ══ */}
            <section aria-label="Vehículos adentro" className="rounded-2xl border border-line bg-surface shadow-[0_22px_44px_-34px_rgba(28,22,48,0.45)] overflow-hidden">
              {visitantes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3 px-4 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center">
                    <Car size={28} strokeWidth={1.5} className="text-[#d3cbe6]" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-muted-ink">Sin vehículos ahora</p>
                    <p className="text-xs text-faint mt-0.5">Los vehículos aparecen aquí al registrar la entrada</p>
                  </div>
                </div>
              ) : visitantesFiltrados.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3 px-4 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-line-soft flex items-center justify-center">
                    <Search size={24} strokeWidth={1.5} className="text-[#d3cbe6]" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-muted-ink">Sin resultados</p>
                    <p className="text-xs text-faint mt-0.5">Prueba con otra placa o quita el filtro</p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Encabezado de columnas (solo PC) */}
                  <div className="hidden lg:grid grid-cols-[12rem_minmax(0,1fr)_9.5rem_7.5rem_6.5rem] gap-x-4 pl-5 pr-4 py-2.5 border-b border-line-soft bg-surface-2
                    text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-ink">
                    <span>Placa</span>
                    <span>Visita · entrada</span>
                    <span>Tiempo</span>
                    <span>A pagar</span>
                    <span className="text-right">Acción</span>
                  </div>
                  <div className="divide-y divide-line-soft">
                    {visitantesFiltrados.map(v => (
                      <FilaVehiculo
                        key={v.id}
                        v={v}
                        activa={panelVisible && seleccionado?.id === v.id}
                        calcularCobro={calcularCobro}
                        onAbrir={() => seleccionar(v)}
                        onSalida={() => salidaRapida(v)}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          </main>
        </div>
      </div>

      {/* ══ PANEL LATERAL: detalle del vehículo / recibo de salida ══
          Celular: hoja que sube desde abajo · Tablet y PC: panel que entra por la derecha */}
      {panelVisible && (
        <>
          <div onClick={volver} aria-hidden className="fixed inset-0 z-[47] bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-200" />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={mostrarPanelRecibo ? 'Recibo de salida' : 'Detalle del vehículo'}
            className="sheet-in fixed z-[48] bg-app flex flex-col overflow-hidden shadow-2xl
              inset-x-0 bottom-0 max-h-[92dvh] rounded-t-3xl
              sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-[26rem] lg:w-[28rem] sm:rounded-t-none sm:rounded-l-3xl"
          >
            {/* Cabecera del panel */}
            <div className="shrink-0 flex items-center gap-3 px-4 py-3 border-b border-line-soft bg-surface">
              <button onClick={volver} aria-label="Cerrar panel"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-ink-2 hover:bg-surface-3 active:scale-[0.95] transition-all">
                <X size={19} />
              </button>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-ink leading-none">
                  {mostrarPanelRecibo ? 'Salida registrada' : 'Detalle del vehículo'}
                </p>
                <p className="mt-1.5 text-sm font-black text-ink truncate">
                  Recibo #{mostrarPanelRecibo ? registroFinalizado?.numero_recibo : seleccionado?.numero_recibo}
                </p>
              </div>
            </div>

            {/* POST-SALIDA */}
            {mostrarPanelRecibo && (
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                <PanelReciboListo
                  registro={registroFinalizado}
                  total={totalFinalizado}
                  vigilanteEntrada={vigEntradaNombre}
                  vigilanteSalida={vigSalidaNombre}
                  config={config}
                  onFallback={() => handlePrint()}
                  onCerrar={volver}
                />
                <div className="hidden">
                  <div ref={componentRef}>
                    <ReciboPrint
                      data={registroFinalizado}
                      total={totalFinalizado}
                      vigilanteEntrada={vigEntradaNombre}
                      vigilanteSalida={vigSalidaNombre}
                      infoCondominio={config}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* DETALLE ACTIVO */}
            {mostrarDetalle && (
              <>
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                  <div className="acc-rise p-4 space-y-3" key={seleccionado.id}>

                    {errorAccion && (
                      <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-100 rounded-2xl">
                        <AlertTriangle size={13} className="text-red-400 shrink-0" />
                        <p className="text-xs text-red-600 dark:text-red-400 flex-1">{errorAccion}</p>
                        <button onClick={() => setErrorAccion('')} className="text-red-300 hover:text-red-500"><X size={13} /></button>
                      </div>
                    )}

                    {/* Placa + estado */}
                    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface px-4 py-6 flex flex-col items-center gap-4 text-center">
                      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-brand to-brand-2" />
                      <PlacaTexto placa={seleccionado.placa?.toUpperCase() || '—'} tipo={seleccionado.tipo_vehiculo} grande />
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md border text-[10px] font-bold uppercase tracking-[0.14em] ${estadoActivo.chip}`}>
                          <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${estadoActivo.dot}`} />
                          {estadoActivo.label}
                        </span>
                      </div>
                    </div>

                    {/* Reloj en vivo */}
                    <TiempoVivo entrada={seleccionado.fecha_entrada} gratis={cobroActivo.total === 0} graciaH={cfgApp.horas_gracia} intervaloH={cfgApp.intervalo_cobro} />

                    {/* Datos */}
                    <div className="grid grid-cols-2 gap-2">
                      <Dato icon={Clock} label="Entrada" value={`${formatHora(seleccionado.fecha_entrada)} · ${formatFecha(seleccionado.fecha_entrada)}`} />
                      <Dato icon={Hourglass} label="Duración" value={duracionTexto(cobroActivo.mins)} />
                      {seleccionado.visita_a && (
                        <Dato icon={User} label="Visita a" value={seleccionado.visita_a} className="col-span-2" />
                      )}
                      {(seleccionado.vigilante_entrada_id || seleccionado.vigilante_nombre) && (
                        <Dato
                          icon={ShieldCheck}
                          label="Vigilante de entrada"
                          value={vigilantes.find(v => v.id === seleccionado.vigilante_entrada_id)?.nombre || '—'}
                          className="col-span-2"
                        />
                      )}
                    </div>

                    {/* Cobro */}
                    <div className="rounded-2xl border border-tint-amber-line bg-tint-amber p-4">
                      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-2">
                        <Clock size={13} className="shrink-0" aria-hidden />
                        {(cobroActivo as any).exento
                          ? 'Vehículo eléctrico: sin cobro'
                          : cobroActivo.total === 0
                            ? `Dentro de ${textoGracia(cfgApp.horas_gracia)} gratuitas`
                            : (cobroActivo as any).conTope
                              ? `Tope diario aplicado (${formatPesos(cfgApp.tope_diario || 0)} por día)`
                              : `Bloque${bloquesActivo > 1 ? 's' : ''} de ${cfgApp.intervalo_cobro}h: ${bloquesActivo} × ${formatPesos(tarifaActivo)}`}
                      </p>
                      <div className="mt-3 flex items-end justify-between gap-3">
                        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ember pb-1">A cobrar ahora</p>
                        <p className="text-4xl font-black tracking-tight leading-none text-ink tabular-nums">{formatPesos(cobroActivo.total)}</p>
                      </div>
                    </div>

                    {/* Acciones admin */}
                    {(puedeEditar || puedeEliminar) && (
                      <div className="flex items-center gap-2">
                        {puedeEditar && (
                          <button onClick={() => { setErrorAccion(''); setModalEditar(true) }}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-surface text-xs font-bold text-ink-2 hover:bg-surface-2 transition-colors">
                            <Pencil size={13} /> Editar
                          </button>
                        )}
                        {puedeEliminar && (
                          <button onClick={() => { setErrorAccion(''); setModalEliminar(true) }}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-100 bg-surface text-xs font-bold text-red-500 hover:bg-red-50 transition-colors">
                            <Trash2 size={13} /> Eliminar
                          </button>
                        )}
                        {!esAdmin && <span className="ml-auto text-[10px] font-bold uppercase tracking-wider text-faint">Permitido por el admin</span>}
                      </div>
                    )}
                  </div>
                </div>

                {/* Acciones fijas abajo: copiar recibo + registrar salida */}
                <div className="shrink-0 flex items-center gap-2.5 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-line-soft bg-surface">
                  <button
                    onClick={copiarRecibo}
                    title="Copiar resumen del recibo"
                    aria-label="Copiar resumen del recibo"
                    className="shrink-0 w-[54px] h-[54px] flex items-center justify-center rounded-2xl
                      border border-line bg-surface text-ink-2 hover:bg-surface-2 active:scale-[0.96] transition-all"
                  >
                    {copiado ? <Check size={19} className="text-emerald-500" /> : <Copy size={18} />}
                  </button>
                  <button
                    onClick={() => setModalSalida(true)}
                    className="flex-1 h-[54px] flex items-center justify-center gap-2.5 rounded-2xl
                      bg-gradient-to-r from-brand to-brand-2 text-brand-ink font-black text-base
                      shadow-[0_16px_30px_-14px_color-mix(in_srgb,var(--color-brand-2)_95%,transparent)] hover:brightness-105 active:scale-[0.98] transition-all
                      focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-2"
                  >
                    <LogOut size={20} /> Registrar salida
                  </button>
                </div>
              </>
            )}
          </aside>
        </>
      )}

      {/* ── Modales ── */}
      {modalSalida && seleccionado && (
        <ModalSalida
          placa={seleccionado.placa?.toUpperCase() || '—'}
          total={calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo, seleccionado.placa).total}
          vigilantes={vigilantes}
          onConfirm={handleConfirmarSalida}
          onClose={() => { setModalSalida(false); if (!panelAbierto) setSeleccionado(null) }}
        />
      )}
      {modalEditar && seleccionado && (
        <ModalEditar
          registro={seleccionado}
          vigilantes={vigilantes}
          onGuardar={handleGuardarEdicion}
          onClose={() => setModalEditar(false)}
        />
      )}
      {modalEliminar && seleccionado && (
        <ModalEliminar
          registro={seleccionado}
          onConfirmar={handleEliminar}
          onClose={() => setModalEliminar(false)}
          cargando={eliminando}
        />
      )}

    </>
  )
}
