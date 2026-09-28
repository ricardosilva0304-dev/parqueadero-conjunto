'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { TopBar } from '@/components/top-bar'
import { useReactToPrint } from 'react-to-print'
import ThermalPrintButton from '@/components/thermal-print-button'
import { createClient } from '@/lib/supabase/client'
import {
  finalizarSalida, getVigilantes, editarRegistro,
  eliminarRegistroAdmin, getRolUsuario, getTotalesRecaudo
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
  Search, Copy, Check, Wallet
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

// Clasifica el tiempo dentro del parqueadero en 3 estados visuales:
// libre (dentro de las horas gratis), cobrando, o tiempo prolongado
// (más de 6h) — para dar una alerta visual de vehículos que llevan
// mucho tiempo adentro. Los strings de clases van completos (no
// interpolados) para que Tailwind los detecte al compilar.
// Clasifica el tiempo dentro del parqueadero en 2 estados visuales:
// libre (dentro de las horas gratis) o cobrando. Los strings de clases
// van completos (no interpolados) para que Tailwind los detecte al compilar.
function estadoTiempo(mins: number, total: number) {
  if (total === 0) {
    return { dot: 'bg-blue-400', text: 'text-blue-600', bg: 'bg-blue-50', barra: 'bg-blue-400', anillo: '#3b82f6', label: 'Tiempo gratis' }
  }
  return { dot: 'bg-emerald-400', text: 'text-emerald-600', bg: 'bg-emerald-50', barra: 'bg-emerald-400', anillo: '#10b981', label: 'Cobrando' }
}

// Progreso circular (conic-gradient) — muestra qué tan avanzado va el
// tiempo dentro del bloque actual (las 2h gratis, o el bloque de 12h
// de cobro vigente). Es puramente visual/informativo.
function AnilloTiempo({ entrada, tipo, calcularCobro, size = 92 }: {
  entrada: string
  tipo: string
  calcularCobro: (entrada: string, tipo: string) => { total: number; mins: number }
  size?: number
}) {
  // Se actualiza cada segundo por sí solo (reloj en vivo + aro continuo)
  const ahora = useAhora()
  const seg = Math.max(0, Math.floor((ahora - new Date(entrada).getTime()) / 1000))
  const { total } = calcularCobro(entrada, tipo)
  const estado = estadoTiempo(Math.floor(seg / 60), total)

  const pct = total === 0
    ? Math.min(seg / 7200, 1)                     // 2 horas gratis
    : Math.min(((seg - 7200) % 43200) / 43200, 1) // bloque de 12h vigente

  const hh = String(Math.floor(seg / 3600)).padStart(2, '0')
  const mm = String(Math.floor((seg % 3600) / 60)).padStart(2, '0')
  const ss = String(seg % 60).padStart(2, '0')

  return (
    <div
      className="relative shrink-0 rounded-full flex items-center justify-center"
      style={{ width: size, height: size, background: `conic-gradient(${estado.anillo} ${pct * 360}deg, #eef1f4 0deg)` }}
    >
      <div className="absolute inset-[7px] rounded-full bg-white flex flex-col items-center justify-center">
        <p className="font-mono text-[13px] font-black text-gray-900 leading-none tabular-nums">{hh}:{mm}:{ss}</p>
        <p className="text-[8px] text-gray-400 mt-1 uppercase tracking-wide">transcurrido</p>
      </div>
    </div>
  )
}

// Fila de información con ícono — usada en el detalle del vehículo en
// vez de la antigua grilla de tarjetas, para un layout tipo "lista".
function FilaInfo({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5 py-1.5">
      <div className="w-7 h-7 rounded-lg bg-gray-50 flex items-center justify-center shrink-0 text-gray-400">
        <Icon size={13} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider leading-none mb-0.5">{label}</p>
        <p className="text-[13px] font-bold text-gray-800 truncate leading-tight">{value}</p>
      </div>
    </div>
  )
}

const inputCls = `w-full px-3 py-3 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors placeholder:text-gray-300`
const selectCls = `w-full px-3 py-3 text-sm rounded-xl border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors cursor-pointer`
const labelCls = "block text-xs font-bold text-gray-500 uppercase tracking-widest mb-2"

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

// ── Tarjeta de vehículo en lista ──────────────────────────────
// Colores por tipo: azul = carro, violeta = moto. Las clases van completas
// (no interpoladas) para que Tailwind las detecte al compilar.
const TARJETA_CFG = {
  carro: {
    border: 'border-blue-100', ring: 'ring-blue-500',
    wash: 'bg-blue-50/70', shapeLight: 'bg-blue-100/70', shapeSolid: 'bg-blue-500',
    pillBg: 'bg-blue-50', pillText: 'text-blue-600', pillIcon: 'bg-blue-500',
    chipBg: 'bg-blue-50', chipText: 'text-blue-600',
    avatarBg: 'bg-blue-100', avatarIcon: 'text-blue-500',
    marca: 'text-blue-500/10', tiempo: 'text-blue-600', punto: 'bg-blue-500',
  },
  moto: {
    border: 'border-violet-100', ring: 'ring-violet-500',
    wash: 'bg-violet-50/70', shapeLight: 'bg-violet-100/70', shapeSolid: 'bg-violet-500',
    pillBg: 'bg-violet-50', pillText: 'text-violet-600', pillIcon: 'bg-violet-500',
    chipBg: 'bg-violet-50', chipText: 'text-violet-600',
    avatarBg: 'bg-violet-100', avatarIcon: 'text-violet-500',
    marca: 'text-violet-500/10', tiempo: 'text-violet-600', punto: 'bg-violet-500',
  },
}

// Imágenes del vehículo (PNG/WebP con fondo transparente) — van en
// /public/vehiculos/. Si no existen, se usa la silueta del ícono como respaldo.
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
  const c = esCarro ? TARJETA_CFG.carro : TARJETA_CFG.moto
  const Icono = esCarro ? Car : esElectrica ? Zap : Bike

  return (
    <button
      onClick={onClick}
      className={`relative w-full text-left rounded-3xl border overflow-hidden bg-white transition-all active:scale-[0.98]
        ${c.border}
        ${activa ? `ring-2 ${c.ring} shadow-lg` : 'shadow-sm hover:shadow-md'}`}
    >
      {/* Decoración de fondo: velo de color, banda diagonal, esquina sólida y
          silueta grande del tipo de vehículo */}
      <div className={`pointer-events-none absolute inset-0 ${c.wash}`} />
      <div className={`pointer-events-none absolute -right-12 -top-10 w-40 h-64 rotate-[24deg] ${c.shapeLight}`} />
      <div className={`pointer-events-none absolute -right-7 top-24 w-20 h-20 rotate-45 rounded-2xl ${c.shapeSolid} opacity-90`} />
      {imgFalla ? (
        <Icono
          size={120}
          strokeWidth={1.2}
          className={`pointer-events-none absolute -right-3 top-1/2 -translate-y-[62%] ${c.marca}`}
        />
      ) : (
        <div className="pointer-events-none absolute right-1 top-[3.4rem] w-[46%] h-[8.5rem] flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={esCarro ? IMG_VEHICULO.carro : IMG_VEHICULO.moto}
            alt=""
            draggable={false}
            onError={() => setImgFalla(true)}
            className="max-w-full max-h-full object-contain drop-shadow-[0_10px_12px_rgba(15,23,42,0.25)]"
          />
        </div>
      )}

      <div className="relative p-4 space-y-3">
        {/* Fila superior: etiqueta + estado */}
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex items-center gap-2 pl-1 pr-3 py-1 rounded-full ${c.pillBg}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${c.pillIcon}`}>
              <Icono size={13} className="text-white" />
            </span>
            <span className={`text-[10px] font-bold tracking-widest uppercase ${c.pillText}`}>Visitante</span>
          </span>
          <span className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 shrink-0">
            <span className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center">
              <Check size={10} strokeWidth={3.5} className="text-white" />
            </span>
            <span className="text-[10px] font-bold tracking-widest uppercase">Activo</span>
          </span>
        </div>

        {/* Placa + tipo */}
        <div>
          <p className={`${(v.placa || '').length > 7 ? 'text-2xl' : 'text-[2rem]'} leading-none font-black tracking-wide text-gray-900 truncate pr-[44%]`}>
            {v.placa?.toUpperCase() || '—'}
          </p>
          <span className={`inline-flex mt-2 px-3 py-1 rounded-full text-[11px] font-bold tracking-widest uppercase ${c.chipBg} ${c.chipText}`}>
            {esElectrica ? 'Eléctrica' : v.tipo_vehiculo}
          </span>
        </div>

        {/* Visita a */}
        <div className="flex items-center gap-2.5 pr-[44%]">
          <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${c.avatarBg}`}>
            <User size={16} className={c.avatarIcon} />
          </div>
          <div className="min-w-0">
            <p className="text-[9px] font-bold tracking-widest uppercase text-gray-400 leading-none mb-1">Visita a</p>
            <p className="text-sm font-black text-gray-900 truncate leading-tight">{v.visita_a || 'Sin destino'}</p>
            <p className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1">
              <Clock size={10} /> Entró {formatHora(v.fecha_entrada)}
            </p>
          </div>
        </div>

        {/* Tiempo en vivo (con segundos) + valor a pagar */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/90 border border-white px-3.5 py-2.5 shadow-sm">
          <div className="min-w-0">
            <p className="text-[9px] font-bold tracking-widest uppercase text-gray-400 leading-none mb-1 flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${c.punto}`} />
              Tiempo
            </p>
            <p className={`font-mono text-lg font-black tabular-nums leading-none ${c.tiempo}`}>
              {formatoReloj(segundos)}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[9px] font-bold tracking-widest uppercase text-gray-400 leading-none mb-1">A pagar</p>
            {total > 0
              ? <p className="text-lg font-black text-gray-900 leading-none">{formatPesos(total)}</p>
              : <p className="text-lg font-black text-emerald-600 leading-none">Gratis</p>}
          </div>
        </div>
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
        <div className="bg-gray-900 px-5 pt-5 pb-4 flex items-center justify-between">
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
            className="w-full py-4 rounded-xl bg-gray-900 text-white text-sm font-black hover:bg-gray-800
              active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed
              flex items-center justify-center gap-2"
          >
            {loading
              ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Procesando...</>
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
                    ${tipoVehiculo === tipo ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300'}`}>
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
              className="flex-1 py-3 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-800 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
              {loading
                ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Guardando...</>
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
          <div className="absolute -left-[34px] -top-[9px] w-4 h-4 rounded-full bg-[#f0f2f5] border border-gray-100" />
          <div className="absolute -right-[34px] -top-[9px] w-4 h-4 rounded-full bg-[#f0f2f5] border border-gray-100" />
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
    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-3">
      <div className="w-20 h-20 rounded-3xl bg-white border border-gray-100 flex items-center justify-center shadow-sm">
        <Car size={36} strokeWidth={1.5} className="text-gray-200" />
      </div>
      <div>
        <p className="font-bold text-gray-400">Selecciona un vehículo</p>
        <p className="text-xs text-gray-300 mt-1">Toca cualquier vehículo de la lista</p>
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
    const fetchTotales = () => { getTotalesRecaudo().then(setTotales) }
    fetchV()
    fetchTotales()
    const ch = supabase.channel(`visitantes_rt_${refreshKey}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, () => {
        fetchV()
        fetchTotales()
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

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
  const estadoActivo = estadoTiempo(cobroActivo.mins, cobroActivo.total)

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

      <div className="min-h-dvh bg-[#f0f2f5]">
        <Sidebar />
        <div className="flex flex-col min-h-dvh lg:ml-64">
          <TopBar titulo="Accesos" />

          <div className="flex h-[calc(100dvh-56px-64px)] lg:h-[calc(100dvh-0px)] overflow-hidden bg-[#f0f2f5] lg:gap-4 lg:p-4">

            {/* ══ COLUMNA LISTA ══════════════════════════════ */}
            <div className={`w-full lg:w-[22rem] xl:w-[26rem] shrink-0 flex flex-col bg-white border-r border-gray-100
              lg:rounded-3xl lg:border lg:border-gray-100 lg:shadow-sm overflow-hidden
              ${vistaMovil === 'detalle' ? 'hidden lg:flex' : 'flex'}`}>

              {/* Cabecera lista — título, botones, stats y búsqueda/filtro */}
              <div className="px-4 py-3.5 border-b border-gray-100 shrink-0 space-y-3">
                <div>
                  <h1 className="font-black text-gray-900 text-[17px] leading-none">Vehículos adentro</h1>
                  <p className="text-[11px] text-gray-400 mt-1">
                    {visitantes.length} {visitantes.length === 1 ? 'activo' : 'activos'} en este momento
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <RegistrarPropietarioModal onSuccess={() => setRefreshKey(k => k + 1)} />
                  <RegistroVisitanteModal onSuccess={() => setRefreshKey(k => k + 1)} />
                </div>

                {/* Stats — grilla de 3 columnas, siempre visibles sin recortarse */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-gray-50 rounded-xl px-2 py-2 min-w-0">
                    <div className="flex items-center gap-1 mb-1">
                      <div className="w-5 h-5 rounded-md bg-white shadow-sm flex items-center justify-center shrink-0">
                        <CalendarDays size={10} className="text-emerald-500" />
                      </div>
                      <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">Hoy</p>
                    </div>
                    <p className="text-[12px] font-black text-emerald-600 leading-tight truncate">{formatPesos(totales.hoy)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-xl px-2 py-2 min-w-0">
                    <div className="flex items-center gap-1 mb-1">
                      <div className="w-5 h-5 rounded-md bg-white shadow-sm flex items-center justify-center shrink-0">
                        <Wallet size={10} className="text-gray-500" />
                      </div>
                      <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">Mes</p>
                    </div>
                    <p className="text-[12px] font-black text-gray-900 leading-tight truncate">{formatPesos(totales.mes)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-xl px-2 py-2 min-w-0">
                    <div className="flex items-center gap-1 mb-1">
                      <div className="w-5 h-5 rounded-md bg-white shadow-sm flex items-center justify-center shrink-0">
                        <Car size={10} className="text-blue-500" />
                      </div>
                      <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wide leading-none truncate">Activos</p>
                    </div>
                    <p className="text-[12px] font-black text-gray-900 leading-tight">{visitantes.length}</p>
                  </div>
                </div>


                {/* Búsqueda por placa + filtro por tipo */}
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-300 pointer-events-none" />
                    <input
                      value={busqueda}
                      onChange={e => setBusqueda(e.target.value)}
                      placeholder="Buscar placa…"
                      className="w-full pl-8 pr-2.5 py-2 text-xs rounded-lg border border-gray-200 bg-white
                        focus:outline-none focus:border-gray-400 placeholder:text-gray-300 text-gray-900 transition-colors"
                    />
                  </div>
                  <div className="flex items-center gap-0.5 bg-gray-50 rounded-lg p-0.5 shrink-0">
                    {([
                      { v: 'todos', label: 'Todos' },
                      { v: 'carro', label: `Carros${totalCarros ? ` · ${totalCarros}` : ''}` },
                      { v: 'moto', label: `Motos${totalMotos ? ` · ${totalMotos}` : ''}` },
                    ] as const).map(op => (
                      <button
                        key={op.v}
                        onClick={() => setFiltroTipo(op.v)}
                        className={`px-2 py-1.5 rounded-md text-[10px] font-bold whitespace-nowrap transition-colors
                          ${filtroTipo === op.v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Lista de vehículos */}
              <div className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-3">
                {visitantes.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-48 gap-3 px-4">
                    <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center">
                      <Car size={28} strokeWidth={1.5} className="text-gray-200" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-semibold text-gray-400">Sin vehículos ahora</p>
                      <p className="text-xs text-gray-300 mt-0.5">Los vehículos aparecen aquí al registrar la entrada</p>
                    </div>
                  </div>
                ) : visitantesFiltrados.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-48 gap-3 px-4">
                    <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center">
                      <Search size={24} strokeWidth={1.5} className="text-gray-200" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-semibold text-gray-400">Sin resultados</p>
                      <p className="text-xs text-gray-300 mt-0.5">Prueba con otra placa o quita el filtro</p>
                    </div>
                  </div>
                ) : (
                  visitantesFiltrados.map(v => (
                    <TarjetaVehiculo
                      key={v.id}
                      v={v}
                      activa={seleccionado?.id === v.id}
                      calcularCobro={calcularCobro}
                      onClick={() => seleccionar(v)}
                      tick={tick}
                    />
                  ))
                )}
              </div>
            </div>

            {/* ══ PANEL DERECHO ══════════════════════════════ */}
            <div className={`flex-1 min-w-0 overflow-y-auto overscroll-contain bg-[#f0f2f5]
              ${vistaMovil === 'lista' && !mostrarPanelRecibo && !mostrarDetalle ? 'hidden lg:flex lg:flex-col' : 'flex flex-col'}`}>

              {/* Botón volver en móvil */}
              {(mostrarPanelRecibo || mostrarDetalle) && (
                <div className="px-4 pt-4 pb-0 lg:hidden shrink-0">
                  <button onClick={volver}
                    className="flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-gray-900 transition-colors">
                    <ChevronLeft size={16} /> Volver a la lista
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

              {/* DETALLE ACTIVO — todo fusionado en una sola tarjeta tipo boleta */}
              {mostrarDetalle && (
                <div className="p-4 lg:p-8 w-full fade-in" key={seleccionado.id}>
                  <div className="max-w-md mx-auto lg:max-w-lg space-y-3">

                    {/* Error */}
                    {errorAccion && (
                      <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-100 rounded-xl">
                        <AlertTriangle size={13} className="text-red-400 shrink-0" />
                        <p className="text-xs text-red-600 flex-1">{errorAccion}</p>
                        <button onClick={() => setErrorAccion('')} className="text-red-300 hover:text-red-500"><X size={13} /></button>
                      </div>
                    )}

                    <div className="bg-white rounded-3xl border border-gray-200 overflow-hidden shadow-sm">
                      {/* Franja superior de estado — color según cuánto tiempo lleva */}
                      <div className={`h-1.5 w-full ${estadoActivo.barra}`} />

                      {/* Encabezado centrado tipo "perfil" */}
                      <div className="px-5 lg:px-7 pt-7 pb-5 flex flex-col items-center text-center">
                        <VehiculoIcon tipo={seleccionado.tipo_vehiculo} size="lg" className="mb-3 shadow-sm" />
                        <h2 className="text-3xl lg:text-4xl font-black text-gray-900 tracking-[0.05em] font-mono">
                          {seleccionado.placa?.toUpperCase() || '—'}
                        </h2>
                        <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 text-[10px] font-bold text-gray-500 uppercase tracking-wide">
                            {seleccionado.placa?.toUpperCase() === 'ELECTRICA' ? 'Eléctrica' : seleccionado.tipo_vehiculo}
                          </span>
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide ${estadoActivo.bg} ${estadoActivo.text}`}>
                            <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${estadoActivo.dot}`} />
                            {estadoActivo.label}
                          </span>
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-gray-100 text-[10px] font-bold text-gray-500 uppercase tracking-wide font-mono">
                            #{seleccionado.numero_recibo}
                          </span>
                        </div>
                      </div>

                      {/* Anillo de tiempo + datos en formato lista */}
                      <div className="px-5 lg:px-7 pb-5 pt-5 border-t border-gray-100 flex items-center gap-5">
                        <AnilloTiempo entrada={seleccionado.fecha_entrada} tipo={seleccionado.tipo_vehiculo} calcularCobro={calcularCobro} />
                        <div className="flex-1 min-w-0 divide-y divide-gray-50">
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

                      {/* Desglose de cobro, estilo boleta con borde perforado */}
                      <div className="relative mx-5 lg:mx-7 border-t border-dashed border-gray-200 pt-4 pb-5">
                        <div className="absolute -left-[30px] -top-[9px] w-4 h-4 rounded-full bg-[#f0f2f5] border border-gray-100" />
                        <div className="absolute -right-[30px] -top-[9px] w-4 h-4 rounded-full bg-[#f0f2f5] border border-gray-100" />
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">
                          {cobroActivo.total === 0
                            ? 'Dentro de las 2 horas gratuitas'
                            : `Bloque${bloquesActivo > 1 ? 's' : ''} de 12h: ${bloquesActivo} × ${formatPesos(tarifaActivo)}`}
                        </p>
                        <div className="flex items-end justify-between gap-3">
                          <p className="text-xs font-bold text-gray-500 uppercase tracking-wide shrink-0">A cobrar ahora</p>
                          <p className="text-3xl font-black text-gray-900 tracking-tight leading-none">
                            {formatPesos(cobroActivo.total)}
                          </p>
                        </div>
                      </div>

                      {/* Acciones admin */}
                      {esAdmin && (
                        <div className="flex items-center gap-2 px-5 lg:px-7 py-3 border-t border-gray-100">
                          <button onClick={() => { setErrorAccion(''); setModalEditar(true) }}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                            <Pencil size={13} /> Editar
                          </button>
                          <button onClick={() => { setErrorAccion(''); setModalEliminar(true) }}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-100 text-xs font-semibold text-red-500 hover:bg-red-50 transition-colors">
                            <Trash2 size={13} /> Eliminar
                          </button>
                          <span className="ml-auto text-[10px] text-gray-300">Solo admin</span>
                        </div>
                      )}

                      {/* Copiar recibo + Registrar salida */}
                      <div className="px-5 lg:px-7 pb-6 pt-1 flex items-center gap-2">
                        <button
                          onClick={copiarRecibo}
                          title="Copiar resumen del recibo"
                          className="shrink-0 w-[52px] h-[52px] flex items-center justify-center rounded-2xl
                            border border-gray-200 text-gray-500 hover:bg-gray-50 active:scale-[0.96] transition-all"
                        >
                          {copiado ? <Check size={19} className="text-emerald-500" /> : <Copy size={18} />}
                        </button>
                        <button
                          onClick={() => setModalSalida(true)}
                          className="flex-1 flex items-center justify-center gap-2.5 py-3.5 rounded-2xl
                            bg-gray-900 text-white font-bold text-base
                            hover:bg-gray-800 active:scale-[0.98] transition-all shadow-sm"
                        >
                          <LogOut size={20} /> Registrar salida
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