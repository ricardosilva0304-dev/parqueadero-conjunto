'use client'

import { useState, useEffect, useRef, useCallback, useId } from 'react'
import { TopBar } from '@/components/top-bar'
import { useReactToPrint } from 'react-to-print'
import ThermalPrintButton from '@/components/thermal-print-button'
import { createClient } from '@/lib/supabase/client'
import {
  finalizarSalida, getVigilantes, editarRegistro,
  eliminarRegistroAdmin, getRolUsuario
} from './actions'
import { Sidebar } from '@/components/sidebar'
import { ReciboPrint } from '@/components/recibo-print'
import RegistroVisitanteModal from '@/components/registro-visitante-modal'
import RegistrarPropietarioModal from '@/components/registrar-propietario-modal'
import { VehiculoIcon } from '@/components/vehiculo-icon'
import {
  Car, LogOut, ChevronLeft, CheckCircle2, AlertCircle,
  X, Pencil, Trash2, Bike, AlertTriangle, Save,
  Clock, Zap, CalendarDays, RotateCcw,
  User, ShieldCheck,
  Search, Copy, Check, Wallet, ChevronRight, CarFront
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
// tinta violeta #1c1630 / #161027 · caléndula #ffb020 → #ff7a2f ·
// texto suave #8a80a6 · superficies #faf8fd / #f4f1f9 · bordes #e8e3f2.
// Carros y motos usan EXACTAMENTE los mismos colores: el tipo se distingue
// por el ícono / la imagen, no por el color.
const BG_PAGINA = '#f4f1f9'

// Estado visual del tiempo: dentro de las horas gratis o cobrando.
function estadoTiempo(total: number) {
  if (total === 0) {
    return { label: 'Tiempo gratis', chip: 'bg-[#f3effb] text-[#5b4a8a] border-[#ded5f2]', dot: 'bg-[#8a80a6]' }
  }
  return { label: 'Cobrando', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' }
}

// Anillo de progreso — qué tan avanzado va el tiempo dentro del bloque
// actual (las 2h gratis, o el bloque de 12h de cobro vigente). SVG con
// degradado caléndula y extremo redondeado; avanza suave cada segundo.
function AnilloTiempo({ entrada, tipo, calcularCobro, size = 132 }: {
  entrada: string
  tipo: string
  calcularCobro: (entrada: string, tipo: string) => { total: number; mins: number }
  size?: number
}) {
  const ahora = useAhora()
  const gid = 'anillo' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const seg = Math.max(0, Math.floor((ahora - new Date(entrada).getTime()) / 1000))
  const { total } = calcularCobro(entrada, tipo)

  const pct = total === 0
    ? Math.min(seg / 7200, 1)                     // 2 horas gratis
    : Math.min(((seg - 7200) % 43200) / 43200, 1) // bloque de 12h vigente

  const hh = String(Math.floor(seg / 3600)).padStart(2, '0')
  const mm = String(Math.floor((seg % 3600) / 60)).padStart(2, '0')
  const ss = String(seg % 60).padStart(2, '0')

  const r = 50
  const circ = 2 * Math.PI * r

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <span aria-hidden className="absolute inset-2 rounded-full bg-[#ffb020]/15 blur-xl" />
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffb020" />
            <stop offset="100%" stopColor="#ff7a2f" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r={r} fill="none" stroke="#eee9f6" strokeWidth="9" />
        {pct > 0 && (
          <circle
            cx="60" cy="60" r={r} fill="none"
            stroke={`url(#${gid})`} strokeWidth="9" strokeLinecap="round"
            strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)}
            style={{ transition: 'stroke-dashoffset 1s linear' }}
          />
        )}
      </svg>
      <div className="absolute inset-[13%] rounded-full bg-white shadow-[inset_0_0_0_1px_#efeaf7] flex flex-col items-center justify-center">
        <p className="font-mono text-[13px] font-black text-[#1c1630] leading-none tabular-nums whitespace-nowrap">{hh}:{mm}:{ss}</p>
        <p className="text-[8px] font-bold text-[#8a80a6] mt-1 uppercase tracking-[0.1em] whitespace-nowrap">transcurrido</p>
      </div>
    </div>
  )
}

// Fila de información con ícono — usada en el detalle del vehículo.
function FilaInfo({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#eee9f6] bg-[#faf8fd] px-3 py-2.5 min-w-0">
      <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#ffb020]/25 to-[#ff7a2f]/10 text-[#c2600a] flex items-center justify-center shrink-0">
        <Icon size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-bold text-[#8a80a6] uppercase tracking-[0.12em] leading-none mb-1">{label}</p>
        <p className="text-sm font-bold text-[#1c1630] line-clamp-2 break-words leading-snug">{value}</p>
      </div>
    </div>
  )
}

const inputCls = `w-full px-3 py-3 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors placeholder:text-gray-300`
const selectCls = `w-full px-3 py-3 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors cursor-pointer`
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
  const campo = "w-full h-11 px-3 text-sm font-semibold rounded-xl border border-[#e8e3f2] bg-white text-[#1c1630] focus:outline-none focus:border-[#ff7a2f] focus:ring-2 focus:ring-[#ff7a2f]/20"

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-sm bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
        <div className="bg-[#161027] px-5 py-4 flex items-center justify-between">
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
              className="h-10 rounded-xl border border-[#e8e3f2] bg-[#faf8fd] text-xs font-extrabold text-[#5b4a8a] hover:bg-[#ffe9d2] hover:border-[#ffd2a8] transition-colors">
              Hoy completo
            </button>
            <button type="button" onClick={() => diaCompleto(diaAnteriorCol())}
              className="h-10 rounded-xl border border-[#e8e3f2] bg-[#faf8fd] text-xs font-extrabold text-[#5b4a8a] hover:bg-[#ffe9d2] hover:border-[#ffd2a8] transition-colors">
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
              className="h-12 rounded-xl border border-[#e8e3f2] text-sm font-extrabold text-[#5b4a8a] hover:bg-[#faf8fd] transition-colors">
              Restablecer
            </button>
            <button type="button" disabled={!!error}
              onClick={() => {
                // Si equivale a "hoy completo", volvemos al modo por defecto
                const r = { desde, hasta }
                onAplicar(esDiaCompleto(r) && desde.slice(0, 10) === hoy ? null : r)
                onClose()
              }}
              className="h-12 rounded-xl bg-gradient-to-r from-[#ff8a2a] to-[#ff6a13] text-white text-sm font-extrabold shadow-[0_10px_20px_-12px_rgba(255,106,19,0.85)] hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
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
      <div className="rounded-xl bg-gray-900 p-3 min-w-0">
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
      <div className="rounded-xl bg-white border border-gray-200 p-3 min-w-0">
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

// ── Tarjeta de vehículo en lista (compacta) ───────────────────
// Imágenes del vehículo (PNG/WebP con fondo transparente) — van en
// /public/vehiculos/. Si no existen, se usa el ícono como respaldo.
const IMG_VEHICULO = {
  carro: '/vehiculos/carro.png',
  moto: '/vehiculos/moto.png',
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

function TarjetaVehiculo({ v, activa, calcularCobro, onClick }: {
  v: any
  activa: boolean
  calcularCobro: (entrada: string, tipo: string) => { total: number; mins: number }
  onClick: () => void
  tick?: number
}) {
  const ahora = useAhora()
  const [imgFalla, setImgFalla] = useState(false)
  const { total } = calcularCobro(v.fecha_entrada, v.tipo_vehiculo)
  const segundos = Math.floor((ahora - new Date(v.fecha_entrada).getTime()) / 1000)

  const esCarro = v.tipo_vehiculo?.toLowerCase() === 'carro'
  const esElectrica = v.placa?.toUpperCase() === 'ELECTRICA'
  const Icono = esCarro ? Car : esElectrica ? Zap : Bike
  const placa = v.placa?.toUpperCase() || '—'

  return (
    <button
      onClick={onClick}
      className={`group relative w-full text-left rounded-2xl overflow-hidden bg-white border transition-all duration-200
        active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-[#ff6a13]
        ${activa
          ? 'border-[#ff6a13] ring-2 ring-[#ff6a13]/30 shadow-[0_14px_30px_-16px_rgba(255,106,19,0.75)]'
          : 'border-[#ebe8f3] shadow-[0_1px_2px_rgba(28,22,48,0.04)] hover:border-[#ffc9a3] hover:shadow-[0_12px_26px_-16px_rgba(28,22,48,0.4)]'}`}
    >
      {/* Diagonal decorativa durazno */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 right-0 w-32 bg-[#ffe6d5]
          [clip-path:polygon(38%_0,100%_0,100%_100%,0_100%)] transition-opacity
          ${activa ? 'opacity-100' : 'opacity-70'}`}
      />

      <div className="relative px-3 pt-3">
        <div className="flex items-center gap-3">
          {/* Miniatura del vehículo */}
          <span className="relative w-16 h-14 shrink-0 rounded-xl bg-[#eeeef8] flex items-center justify-center overflow-hidden">
            {imgFalla ? (
              <Icono size={22} className="text-[#8a80a6]" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={esCarro ? IMG_VEHICULO.carro : IMG_VEHICULO.moto}
                alt=""
                draggable={false}
                onError={() => setImgFalla(true)}
                className="w-full h-full object-contain scale-[1.15] drop-shadow-[0_4px_5px_rgba(28,22,48,0.25)]"
              />
            )}
          </span>

          <div className="min-w-0 flex-1">
            <p className={`${placa.length > 7 ? 'text-base' : 'text-xl'} font-extrabold tracking-tight text-[#0f0d24] leading-none truncate`}>
              {placa}
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#8a86a3]">
              <Icono size={13} className="text-[#ff6a13] shrink-0" />
              <span className="truncate">{esElectrica ? 'Eléctrica' : v.tipo_vehiculo}</span>
            </p>
          </div>

          <span className="self-start shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#ffece0] border border-[#ffcfb0] pl-2 pr-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#ff6a13]">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ff6a13] opacity-60" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#ff6a13]" />
            </span>
            Activo
          </span>
        </div>

        {/* Separador + visita a + hora de entrada */}
        <div className="mt-2 border-t border-[#e9e7f3] pt-1.5 flex items-center gap-2 min-w-0">
          <User size={14} className="text-[#8a86a3] shrink-0" />
          <p className="text-[13px] font-extrabold text-[#0f0d24] truncate leading-tight">{v.visita_a || 'Sin destino'}</p>
        </div>
        <p className="mt-0.5 pl-[22px] text-[11px] font-medium text-[#8a86a3] flex items-center gap-1.5">
          <Clock size={11} className="shrink-0" /> Entró {formatHora(v.fecha_entrada)}
        </p>
      </div>

      {/* Tiempo en vivo + valor a pagar */}
      <div className="relative mt-2 flex items-center justify-between gap-2 border-t border-[#efeef7] bg-[#f6f6fb] px-3 py-2">
        <p className="flex items-center gap-2 text-[15px] font-extrabold tabular-nums leading-none text-[#ff6a13]">
          <span className="w-[18px] h-[18px] rounded-full bg-[#ffe6d5] flex items-center justify-center shrink-0">
            <Clock size={11} className="text-[#ff6a13]" strokeWidth={2.6} />
          </span>
          {formatoReloj(segundos)}
        </p>
        <p className="flex items-center gap-1.5 leading-none">
          <span className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#8a86a3]">A pagar</span>
          <span className="rounded-full bg-[#ffe6d5] px-2.5 py-0.5 text-[13px] font-extrabold text-[#ff6a13]">
            {total > 0 ? formatPesos(total) : 'Gratis'}
          </span>
        </p>
      </div>
    </button>
  )
}

// ── Modal salida ──────────────────────────────────────────────
function ModalSalida({ placa, total, vigilantes, onConfirm, onClose }: {
  placa: string
  total: number
  vigilantes: { id: string; nombre: string }[]
  onConfirm: (estado: 'pagado' | 'pendiente', vigilanteId?: string, motivo?: string) => void
  onClose: () => void
}) {
  const [opcion, setOpcion] = useState<'pagado' | 'pendiente' | null>(null)
  const [motivo, setMotivo] = useState('')
  const [vigilanteId, setVigilanteId] = useState('')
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
      <div className="relative w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
        {/* Cabecera */}
        <div className="bg-[#161027] px-5 pt-5 pb-4 flex items-center justify-between">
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
                      : 'border-gray-100 bg-white hover:border-gray-200'}`}>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center
                    ${opcion === op
                      ? op === 'pagado' ? 'bg-emerald-100' : 'bg-amber-100'
                      : 'bg-gray-100'}`}>
                    {op === 'pagado'
                      ? <CheckCircle2 size={22} className={opcion === op ? 'text-emerald-600' : 'text-gray-300'} />
                      : <AlertCircle size={22} className={opcion === op ? 'text-amber-600' : 'text-gray-300'} />}
                  </div>
                  <p className={`font-bold text-sm ${opcion === op
                    ? op === 'pagado' ? 'text-emerald-800' : 'text-amber-800'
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
            </div>
          )}

          <button
            onClick={handleConfirm}
            disabled={!puedeConfirmar || loading}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black
              shadow-[0_12px_24px_-12px_rgba(255,122,47,0.85)] hover:brightness-105
              active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none
              flex items-center justify-center gap-2"
          >
            {loading
              ? <><div className="w-4 h-4 border-2 border-[#2a1600]/30 border-t-[#2a1600] rounded-full animate-spin" />Procesando...</>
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
      <div className="relative w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100 sticky top-0 bg-white z-10">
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
                    ${tipoVehiculo === tipo ? 'border-[#161027] bg-[#161027] text-white' : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300'}`}>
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
              className="w-full px-3 py-3 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900 placeholder:text-gray-300 resize-none transition-colors" />
          </div>
          {error && (
            <div className="flex items-center gap-2 px-3 py-2.5 bg-red-50 border border-red-100 rounded-xl">
              <AlertTriangle size={13} className="text-red-400 shrink-0" />
              <p className="text-xs text-red-600">{error}</p>
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} disabled={loading}
              className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50">
              Cancelar
            </button>
            <button onClick={handleGuardar} disabled={loading}
              className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] text-sm font-black hover:brightness-105 transition-all disabled:opacity-60 flex items-center justify-center gap-2">
              {loading
                ? <><div className="w-4 h-4 border-2 border-[#2a1600]/30 border-t-[#2a1600] rounded-full animate-spin" />Guardando...</>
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
      <div className="relative bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden">
        <div className="bg-red-50 border-b border-red-100 px-5 py-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
            <Trash2 size={18} className="text-red-600" />
          </div>
          <div>
            <p className="font-bold text-red-800">Eliminar registro</p>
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
  const pagado = registro.estado_pago !== 'pendiente'
  return (
    <div className="p-4 sm:p-6 max-w-md mx-auto w-full space-y-4 fade-in">
      {/* Check grande */}
      <div className={`rounded-2xl p-5 flex items-center gap-4
        ${pagado ? 'bg-emerald-500' : 'bg-amber-500'}`}>
        <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center shrink-0">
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
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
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
          <div className="absolute -left-[34px] -top-[9px] w-4 h-4 rounded-full bg-[#f4f1f9] border border-gray-100" />
          <div className="absolute -right-[34px] -top-[9px] w-4 h-4 rounded-full bg-[#f4f1f9] border border-gray-100" />
        </div>

        {/* Total cobrado — resaltado en color de acento, no en caja oscura */}
        <div className={`p-5 flex items-center justify-between ${pagado ? 'bg-emerald-50/40' : 'bg-amber-50/40'}`}>
          <div>
            <p className={`text-xs uppercase tracking-wider mb-1 ${pagado ? 'text-emerald-600/70' : 'text-amber-600/70'}`}>Total cobrado</p>
            <p className={`text-3xl font-black ${pagado ? 'text-emerald-600' : 'text-amber-600'}`}>{formatPesos(total)}</p>
            {total === 0 && <p className="text-xs text-gray-400 mt-0.5">Menos de 2 horas — sin cobro</p>}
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
          <p className="text-xs text-amber-700">{registro.motivo_pendiente}</p>
        </div>
      )}

      {/* Imprimir */}
      <ThermalPrintButton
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

// ── Panel vacío ───────────────────────────────────────────────
function PanelVacio() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-4">
      <div className="relative w-24 h-24 rounded-[28px] bg-white border border-[#e6e0f2] flex items-center justify-center shadow-[0_20px_40px_-24px_rgba(28,22,48,0.45)] overflow-hidden">
        <span aria-hidden className="absolute inset-y-0 right-0 w-14 bg-gradient-to-br from-[#ffb020]/25 to-[#ff7a2f]/5 [clip-path:polygon(40%_0,100%_0,100%_100%,0_100%)]" />
        <Car size={40} strokeWidth={1.6} className="relative text-[#e8790f]" />
      </div>
      <div>
        <p className="font-black text-[#1c1630]">Selecciona un vehículo</p>
        <p className="text-xs text-[#8a80a6] mt-1">Toca cualquier vehículo de la lista para ver su detalle</p>
      </div>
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
  const [vistaMovil, setVistaMovil] = useState<'lista' | 'detalle'>('lista')
  const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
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

  const calcularCobro = (entrada: string, tipo: string) => {
    const mins = Math.floor((Date.now() - new Date(entrada).getTime()) / 60000)
    const horas = mins / 60
    let total = 0
    if (config && horas > 2) {
      const bloques = Math.ceil(horas / 12)
      const tarifa = tipo?.toLowerCase() === 'moto' ? config.tarifa_moto : config.tarifa_carro
      total = bloques * tarifa
    }
    return { total, mins }
  }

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
    const { total, mins } = calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo)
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
      const { total } = calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo)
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
      setVistaMovil('detalle')
    } catch (e: any) {
      setErrorAccion(e?.message || 'Error al procesar la salida.')
      setModalSalida(false)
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
    setVistaMovil('lista')
    setModalEliminar(false)
    setEliminando(false)
  }

  const seleccionar = (v: any) => {
    setRegistroFinalizado(null)
    setSeleccionado(v)
    setVistaMovil('detalle')
    setErrorAccion('')
  }
  const volver = () => {
    setSeleccionado(null)
    setRegistroFinalizado(null)
    setVistaMovil('lista')
  }

  const mostrarPanelRecibo = !!registroFinalizado
  const mostrarDetalle = !mostrarPanelRecibo && !!seleccionado

  // Datos derivados del vehículo seleccionado, usados en el detalle
  // (anillo de tiempo, estado por color, desglose de la tarifa)
  const cobroActivo = seleccionado
    ? calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo)
    : { total: 0, mins: 0 }
  const horasActivo = cobroActivo.mins / 60
  const bloquesActivo = horasActivo > 2 ? Math.ceil(horasActivo / 12) : 0
  const tarifaActivo = seleccionado && config
    ? (seleccionado.tipo_vehiculo?.toLowerCase() === 'moto' ? config.tarifa_moto : config.tarifa_carro)
    : 0
  const estadoActivo = estadoTiempo(cobroActivo.total)
  const esCarroActivo = seleccionado?.tipo_vehiculo?.toLowerCase() === 'carro'
  const esElectricaActivo = seleccionado?.placa?.toUpperCase() === 'ELECTRICA'
  const IconoActivo = esCarroActivo ? CarFront : esElectricaActivo ? Zap : Bike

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

      <div className="flex flex-col h-dvh bg-[#f4f1f9]">
        <Sidebar />
        <div className="flex flex-col flex-1 min-h-0 lg:ml-64">
          <TopBar titulo="Accesos" />

          <div className="flex flex-1 min-h-0 overflow-hidden lg:gap-4 lg:p-4">

            {/* ══ COLUMNA LISTA — más ancha en PC, tarjetas en 2 columnas ══ */}
            <div className={`w-full lg:w-[23rem] xl:w-[35rem] 2xl:w-[41rem] shrink-0 flex flex-col bg-white
              lg:rounded-3xl lg:border lg:border-[#e8e3f2] lg:shadow-[0_22px_44px_-30px_rgba(28,22,48,0.4)]
              overflow-y-auto lg:overflow-hidden overscroll-contain
              ${vistaMovil === 'detalle' ? 'hidden lg:flex' : 'flex'}`}>

              {/* Cabecera — título, botones, stats y búsqueda/filtro */}
              <div className="px-4 pt-4 pb-3.5 lg:border-b border-[#efeaf7] shrink-0 space-y-3.5">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] flex items-center justify-center shrink-0 shadow-[0_10px_20px_-10px_rgba(255,122,47,0.95)]">
                      <Car size={20} className="text-[#2a1600]" strokeWidth={2.4} />
                    </span>
                    <div className="min-w-0">
                      <h1 className="font-black text-[#1c1630] text-[17px] leading-none">Vehículos adentro</h1>
                      <p className="text-[11px] text-[#8a80a6] mt-1.5">
                        {visitantes.length} {visitantes.length === 1 ? 'activo' : 'activos'} en este momento
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 xl:w-[19rem] shrink-0">
                    <RegistrarPropietarioModal onSuccess={() => setRefreshKey(k => k + 1)} />
                    <RegistroVisitanteModal onSuccess={() => setRefreshKey(k => k + 1)} />
                  </div>
                </div>

                {/* Stats — Hoy y Mes con filtro de fecha; Activos fijo */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    {
                      key: 'hoy', icon: CalendarDays, valor: formatPesos(totales.hoy),
                      label: !rangoHoy ? 'Hoy' : esDiaCompleto(rangoHoy)
                        ? fmtFechaTextoCol(rangoHoy.desde.slice(0, 10), { day: 'numeric', month: 'short' })
                        : 'Rango',
                      sub: rangoHoy && !esDiaCompleto(rangoHoy) ? `${fmtRangoPunto(rangoHoy.desde)} → ${fmtRangoPunto(rangoHoy.hasta)}` : '',
                      filtrado: !!rangoHoy,
                      reset: () => setRangoHoy(null),
                      abrir: () => setModalRango(true),
                      titulo: 'Elegir día u horario',
                      input: null,
                    },
                    {
                      key: 'mes', icon: Wallet, valor: formatPesos(totales.mes),
                      label: mesFiltro === mesActualCol() ? 'Mes' : labelMes(mesFiltro).replace(' de ', ' '),
                      filtrado: mesFiltro !== mesActualCol(),
                      reset: () => setMesFiltro(mesActualCol()),
                      abrir: () => { const el = inputMesRef.current; try { el?.showPicker() } catch { el?.click() } },
                      sub: '',
                      titulo: 'Elegir mes',
                      input: (
                        <input ref={inputMesRef} type="month" tabIndex={-1} aria-hidden value={mesFiltro} max={mesActualCol()}
                          onChange={e => { if (e.target.value) setMesFiltro(e.target.value) }}
                          className="absolute right-0 bottom-0 w-0 h-0 opacity-0 pointer-events-none" />
                      ),
                    },
                  ].map(({ key, icon: Icon, valor, label, sub, filtrado, reset, abrir, titulo, input }) => (
                    <div key={key} className={`relative flex items-center gap-2.5 rounded-2xl border px-2.5 py-2 min-w-0
                      ${filtrado ? 'bg-[#fff6ec] border-[#ffd2a8]' : 'bg-[#faf8fd] border-[#eee9f6]'}`}>
                      <span className="hidden sm:flex lg:hidden xl:flex w-8 h-8 rounded-xl bg-gradient-to-br from-[#ffb020]/25 to-[#ff7a2f]/10 text-[#c2600a] items-center justify-center shrink-0">
                        <Icon size={15} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`text-[10px] font-bold text-[#8a80a6] uppercase tracking-[0.12em] leading-none truncate ${filtrado ? 'pr-14' : 'pr-8'} sm:pr-0`}>{label}</p>
                        <p className="text-[15px] sm:text-sm font-black text-[#1c1630] leading-tight mt-1.5 sm:mt-1 whitespace-nowrap tabular-nums">{valor}</p>
                        {sub && <p title={sub} className="text-[9px] font-semibold text-[#c2600a] mt-0.5 truncate">{sub}</p>}
                      </div>
                      <div className="absolute top-1.5 right-1.5 flex flex-row items-center gap-1 sm:static sm:flex-col shrink-0">
                        <button type="button" onClick={abrir} title={titulo} aria-label={titulo}
                          className="w-6 h-6 rounded-lg flex items-center justify-center text-[#c2600a] bg-white/80 border border-[#eee9f6] hover:bg-[#ffe9d2] transition-colors">
                          <CalendarDays size={12} />
                        </button>
                        {filtrado && (
                          <button type="button" onClick={reset} title="Volver al actual" aria-label="Volver al actual"
                            className="w-6 h-4 flex items-center justify-center text-[#8a80a6] hover:text-[#ff6a13] transition-colors">
                            <RotateCcw size={11} />
                          </button>
                        )}
                      </div>
                      {input}
                    </div>
                  ))}
                  <div className="col-span-2 sm:col-span-1 flex items-center gap-2.5 rounded-2xl bg-[#faf8fd] border border-[#eee9f6] px-2.5 py-2 min-w-0">
                    <span className="hidden sm:flex lg:hidden xl:flex w-8 h-8 rounded-xl bg-gradient-to-br from-[#ffb020]/25 to-[#ff7a2f]/10 text-[#c2600a] items-center justify-center shrink-0">
                      <Car size={15} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-[#8a80a6] uppercase tracking-[0.12em] leading-none truncate">Activos</p>
                      <p className="text-[15px] sm:text-sm font-black text-[#1c1630] leading-tight mt-1 whitespace-nowrap tabular-nums">{String(visitantes.length)}</p>
                    </div>
                  </div>
                </div>
                {modalRango && (
                  <ModalRangoHoy actual={rangoHoy} onAplicar={setRangoHoy} onClose={() => setModalRango(false)} />
                )}

                {/* Búsqueda por placa + filtro por tipo */}
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#b3aac8] pointer-events-none" />
                    <input
                      value={busqueda}
                      onChange={e => setBusqueda(e.target.value)}
                      placeholder="Buscar placa…"
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#e8e3f2] bg-white text-[#1c1630]
                        focus:outline-none focus:border-[#ffb020] focus:ring-2 focus:ring-[#ffb020]/25 placeholder:text-[#b3aac8] transition-all"
                    />
                  </div>
                  <div className="flex items-center gap-0.5 bg-[#f4f1f9] rounded-xl p-1 shrink-0">
                    {([
                      { v: 'todos', label: 'Todos' },
                      { v: 'carro', label: `Carros${totalCarros ? ` · ${totalCarros}` : ''}` },
                      { v: 'moto', label: `Motos${totalMotos ? ` · ${totalMotos}` : ''}` },
                    ] as const).map(op => (
                      <button
                        key={op.v}
                        onClick={() => setFiltroTipo(op.v)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all
                          ${filtroTipo === op.v
                            ? 'bg-[#161027] text-white shadow-sm'
                            : 'text-[#8a80a6] hover:text-[#1c1630]'}`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Lista de vehículos — grilla de 2 columnas en pantallas anchas */}
              <div className="shrink-0 lg:shrink lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain bg-[#faf8fd]/70 p-3 pb-6 lg:pb-3">
                {visitantes.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-48 gap-3 px-4">
                    <div className="w-16 h-16 rounded-2xl bg-white border border-[#eee9f6] flex items-center justify-center">
                      <Car size={28} strokeWidth={1.5} className="text-[#d3cbe6]" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-bold text-[#8a80a6]">Sin vehículos ahora</p>
                      <p className="text-xs text-[#b3aac8] mt-0.5">Los vehículos aparecen aquí al registrar la entrada</p>
                    </div>
                  </div>
                ) : visitantesFiltrados.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-48 gap-3 px-4">
                    <div className="w-16 h-16 rounded-2xl bg-white border border-[#eee9f6] flex items-center justify-center">
                      <Search size={24} strokeWidth={1.5} className="text-[#d3cbe6]" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-bold text-[#8a80a6]">Sin resultados</p>
                      <p className="text-xs text-[#b3aac8] mt-0.5">Prueba con otra placa o quita el filtro</p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5 content-start">
                    {visitantesFiltrados.map(v => (
                      <TarjetaVehiculo
                        key={v.id}
                        v={v}
                        activa={seleccionado?.id === v.id}
                        calcularCobro={calcularCobro}
                        onClick={() => seleccionar(v)}
                        tick={tick}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* ══ PANEL DERECHO ══════════════════════════════ */}
            <div className={`flex-1 min-w-0 overflow-y-auto overscroll-contain
              ${vistaMovil === 'lista' && !mostrarPanelRecibo && !mostrarDetalle ? 'hidden lg:flex lg:flex-col' : 'flex flex-col'}`}>

              {/* Botón volver en móvil */}
              {(mostrarPanelRecibo || mostrarDetalle) && (
                <div className="px-3 pt-3 pb-0 lg:hidden shrink-0">
                  <button onClick={volver}
                    className="inline-flex items-center gap-1 pl-2 pr-3.5 py-2 rounded-full bg-white border border-[#e6e0f2] text-sm font-bold text-[#1c1630] shadow-sm active:scale-[0.97] transition-all">
                    <ChevronLeft size={17} className="text-[#e8790f]" /> Volver a la lista
                  </button>
                </div>
              )}

              {/* POST-SALIDA */}
              {mostrarPanelRecibo && (
                <>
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
                </>
              )}

              {/* DETALLE ACTIVO — tema claro, tarjeta tipo boleto */}
              {mostrarDetalle && (
                <div className="acc-rise p-3 sm:p-4 lg:p-1 xl:p-2 w-full" key={seleccionado.id}>
                  <div className="max-w-[34rem] mx-auto space-y-3">

                    {/* Error */}
                    {errorAccion && (
                      <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-100 rounded-2xl">
                        <AlertTriangle size={13} className="text-red-400 shrink-0" />
                        <p className="text-xs text-red-600 flex-1">{errorAccion}</p>
                        <button onClick={() => setErrorAccion('')} className="text-red-300 hover:text-red-500"><X size={13} /></button>
                      </div>
                    )}

                    <div className="@container relative overflow-hidden rounded-[28px] bg-white border border-[#e6e0f2] shadow-[0_30px_60px_-32px_rgba(28,22,48,0.5)]">

                      {/* ── Hero: ícono, placa y chips ── */}
                      <div className="relative overflow-hidden px-5 pt-9 pb-6 flex flex-col items-center text-center bg-gradient-to-b from-[#fff5e2] via-[#fffaf1] to-white">
                        <span className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#ffb020] to-[#ff7a2f]" />
                        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-gradient-to-br from-[#ffb020]/25 to-[#ff7a2f]/5 [clip-path:polygon(45%_0,100%_0,100%_100%,0_100%)]" />
                        <span aria-hidden className="pointer-events-none absolute -left-16 -top-20 w-52 h-52 rounded-full bg-[#ffb020]/15 blur-3xl" />

                        <span className="relative w-[68px] h-[68px] rounded-[22px] bg-gradient-to-br from-[#ffb020] to-[#ff7a2f] ring-4 ring-white flex items-center justify-center shadow-[0_16px_30px_-10px_rgba(255,122,47,0.9)]">
                          <IconoActivo size={30} className="text-[#2a1600]" strokeWidth={2.3} />
                        </span>
                        <h2 className="relative mt-4 text-4xl @sm:text-5xl font-black font-mono tracking-[0.06em] text-[#1c1630] break-all leading-none">
                          {seleccionado.placa?.toUpperCase() || '—'}
                        </h2>
                        <div className="relative flex flex-wrap items-center justify-center gap-2 mt-4">
                          <span className="inline-flex items-center px-3 py-1 rounded-full border border-[#ded5f2] bg-white/80 text-[10px] font-bold text-[#5b4a8a] uppercase tracking-[0.14em]">
                            {esElectricaActivo ? 'Eléctrica' : seleccionado.tipo_vehiculo}
                          </span>
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-bold uppercase tracking-[0.14em] ${estadoActivo.chip}`}>
                            <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${estadoActivo.dot}`} />
                            {estadoActivo.label}
                          </span>
                          <span className="inline-flex items-center px-3 py-1 rounded-full border border-[#ded5f2] bg-white/80 text-[10px] font-bold text-[#5b4a8a] tracking-[0.1em] font-mono">
                            #{seleccionado.numero_recibo}
                          </span>
                        </div>
                      </div>

                      {/* ── Anillo de tiempo + datos ── */}
                      <div className="px-5 py-5 flex flex-col items-center gap-5 @[26rem]:flex-row">
                        <AnilloTiempo entrada={seleccionado.fecha_entrada} tipo={seleccionado.tipo_vehiculo} calcularCobro={calcularCobro} />
                        <div className="w-full min-w-0 space-y-2 @[26rem]:flex-1">
                          <FilaInfo
                            icon={Clock}
                            label="Entrada"
                            value={`${formatHora(seleccionado.fecha_entrada)} · ${formatFecha(seleccionado.fecha_entrada)}`}
                          />
                          {seleccionado.visita_a && (
                            <FilaInfo icon={User} label="Visita a" value={seleccionado.visita_a} />
                          )}
                          {(seleccionado.vigilante_entrada_id || seleccionado.vigilante_nombre) && (
                            <FilaInfo
                              icon={ShieldCheck}
                              label="Vigilante"
                              value={vigilantes.find(v => v.id === seleccionado.vigilante_entrada_id)?.nombre || '—'}
                            />
                          )}
                        </div>
                      </div>

                      {/* ── Borde perforado estilo boleto ── */}
                      <div className="relative mx-5 border-t border-dashed border-[#ddd5ee]">
                        <span className="absolute -left-[30px] -top-[10px] w-5 h-5 rounded-full bg-[#f4f1f9] border border-[#e6e0f2]" />
                        <span className="absolute -right-[30px] -top-[10px] w-5 h-5 rounded-full bg-[#f4f1f9] border border-[#e6e0f2]" />
                      </div>

                      {/* ── Desglose y total ── */}
                      <div className="px-5 pt-5 pb-4 space-y-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-[#f3effb] text-[#5b4a8a] flex items-center justify-center shrink-0">
                            <Clock size={15} />
                          </span>
                          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#5b4a8a]">
                            {cobroActivo.total === 0
                              ? 'Dentro de las 2 horas gratuitas'
                              : `Bloque${bloquesActivo > 1 ? 's' : ''} de 12h: ${bloquesActivo} × ${formatPesos(tarifaActivo)}`}
                          </p>
                        </div>

                        <div className="relative overflow-hidden rounded-2xl border border-[#ffd58a]/70 bg-gradient-to-r from-[#fff1d2] via-[#fff7e6] to-white px-4 py-4 flex items-center justify-between gap-3">
                          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-gradient-to-br from-[#ffb020]/20 to-transparent [clip-path:polygon(40%_0,100%_0,100%_100%,0_100%)]" />
                          <p className="relative text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a5a10]">A cobrar ahora</p>
                          <p className="relative text-4xl font-black tracking-tight leading-none text-[#1c1630] tabular-nums">
                            {formatPesos(cobroActivo.total)}
                          </p>
                        </div>
                      </div>

                      {/* ── Acciones admin ── */}
                      {esAdmin && (
                        <div className="flex items-center gap-2 px-5 pb-3">
                          <button onClick={() => { setErrorAccion(''); setModalEditar(true) }}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#e6e0f2] text-xs font-bold text-[#5b4a8a] hover:bg-[#faf8fd] transition-colors">
                            <Pencil size={13} /> Editar
                          </button>
                          <button onClick={() => { setErrorAccion(''); setModalEliminar(true) }}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-100 text-xs font-bold text-red-500 hover:bg-red-50 transition-colors">
                            <Trash2 size={13} /> Eliminar
                          </button>
                          <span className="ml-auto text-[10px] font-bold uppercase tracking-wider text-[#b3aac8]">Solo admin</span>
                        </div>
                      )}

                      {/* ── Copiar recibo + Registrar salida ── */}
                      <div className="px-5 pb-5 flex items-center gap-2.5">
                        <button
                          onClick={copiarRecibo}
                          title="Copiar resumen del recibo"
                          aria-label="Copiar resumen del recibo"
                          className="shrink-0 w-[54px] h-[54px] flex items-center justify-center rounded-2xl
                            border border-[#e6e0f2] bg-white text-[#5b4a8a] hover:bg-[#faf8fd] active:scale-[0.96] transition-all"
                        >
                          {copiado ? <Check size={19} className="text-emerald-500" /> : <Copy size={18} />}
                        </button>
                        <button
                          onClick={() => setModalSalida(true)}
                          className="group relative flex-1 h-[54px] overflow-hidden flex items-center justify-center gap-2.5 rounded-2xl
                            bg-gradient-to-r from-[#ffb020] to-[#ff7a2f] text-[#2a1600] font-black text-base
                            shadow-[0_16px_30px_-14px_rgba(255,122,47,0.95)] hover:brightness-105 active:scale-[0.98] transition-all
                            focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff7a2f]"
                        >
                          <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/4 -skew-x-[20deg] bg-white/35 blur-md
                            transition-transform duration-700 ease-out group-hover:translate-x-[550%]" />
                          <LogOut size={20} className="relative" />
                          <span className="relative">Registrar salida</span>
                          <ChevronRight size={18} className="absolute right-4 opacity-60 transition-transform group-hover:translate-x-0.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* VACÍO */}
              {!mostrarPanelRecibo && !mostrarDetalle && <PanelVacio />}
            </div>
          </div>
        </div>
      </div>

      {/* ── Modales ── */}
      {modalSalida && seleccionado && (
        <ModalSalida
          placa={seleccionado.placa?.toUpperCase() || '—'}
          total={calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo).total}
          vigilantes={vigilantes}
          onConfirm={handleConfirmarSalida}
          onClose={() => setModalSalida(false)}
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