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
  User, ShieldCheck, Timer, DollarSign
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
function TarjetaVehiculo({ v, activa, calcularCobro, onClick, tick }: {
  v: any
  activa: boolean
  calcularCobro: (entrada: string, tipo: string) => { total: number; mins: number }
  onClick: () => void
  tick: number
}) {
  const { total, mins } = calcularCobro(v.fecha_entrada, v.tipo_vehiculo)
  const esCarro = v.tipo_vehiculo?.toLowerCase() === 'carro'
  const esElectrica = v.placa?.toUpperCase() === 'ELECTRICA'

  return (
    <button
      onClick={onClick}
      className={`relative w-full text-left pl-4 pr-3.5 py-3.5 border-b border-gray-100 transition-all active:scale-[0.99]
        ${activa
          ? 'bg-gray-900 border-b-gray-900'
          : 'bg-white hover:bg-gray-50'}`}
    >
      {/* Barra de acento cuando está activa/seleccionada */}
      {activa && <span className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-400" />}

      <div className="flex items-center gap-3">
        {/* Ícono tipo vehículo */}
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0
          ${activa
            ? esCarro ? 'bg-blue-500' : 'bg-violet-500'
            : esCarro ? 'bg-blue-50' : 'bg-violet-50'}`}>
          {esCarro
            ? <Car size={18} className={activa ? 'text-white' : 'text-blue-500'} />
            : esElectrica
              ? <Zap size={18} className={activa ? 'text-white' : 'text-violet-500'} />
              : <Bike size={18} className={activa ? 'text-white' : 'text-violet-500'} />}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className={`font-black text-base tracking-widest ${activa ? 'text-white' : 'text-gray-900'}`}>
              {v.placa?.toUpperCase() || '—'}
            </span>
            {total > 0
              ? <span className={`text-xs font-black shrink-0 px-2 py-0.5 rounded-full
                  ${activa ? 'bg-emerald-400/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'}`}>
                {formatPesos(total)}
              </span>
              : <span className={`text-xs font-semibold shrink-0 ${activa ? 'text-white/40' : 'text-gray-300'}`}>
                Gratis
              </span>
            }
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className={`inline-flex items-center gap-1.5 text-xs ${activa ? 'text-white/50' : 'text-gray-400'}`}>
              <span className="w-1 h-1 rounded-full bg-emerald-500 shrink-0" />
              Entró {formatHora(v.fecha_entrada)}
            </span>
            <span className={`text-xs ${activa ? 'text-white/30' : 'text-gray-200'}`}>·</span>
            <span className={`inline-flex items-center gap-1 text-xs font-semibold
              ${activa ? 'text-white/60' : 'text-gray-500'}`}>
              <Clock size={10} />{duracionTexto(mins)}
            </span>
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
        <div className="flex flex-col min-h-dvh lg:ml-60">
          <TopBar titulo="Accesos" />

          <div className="flex h-[calc(100dvh-56px-64px)] lg:h-[calc(100dvh-0px)] overflow-hidden">

            {/* ══ COLUMNA LISTA ══════════════════════════════ */}
            <div className={`w-full lg:w-80 xl:w-96 shrink-0 flex flex-col bg-white border-r border-gray-100
              ${vistaMovil === 'detalle' ? 'hidden lg:flex' : 'flex'}`}>

              {/* Cabecera lista — título, contador, botones y totales del día/mes */}
              <div className="px-4 py-3.5 border-b border-gray-100 shrink-0 space-y-3">
                <div className="flex items-center justify-between">
                  <h1 className="font-black text-gray-900 text-[15px]">Vehículos adentro</h1>
                  <span className="text-xs text-gray-400">
                    {visitantes.length} {visitantes.length === 1 ? 'activo' : 'activos'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <RegistrarPropietarioModal onSuccess={() => setRefreshKey(k => k + 1)} />
                  <RegistroVisitanteModal onSuccess={() => setRefreshKey(k => k + 1)} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-gray-50 rounded-xl px-3 py-2">
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-0.5 flex items-center gap-1">
                      <CalendarDays size={11} /> Hoy
                    </p>
                    <p className="text-[15px] font-black text-emerald-600 leading-none">{formatPesos(totales.hoy)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-xl px-3 py-2">
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-0.5">Este mes</p>
                    <p className="text-[15px] font-black text-gray-900 leading-none">{formatPesos(totales.mes)}</p>
                  </div>
                </div>
              </div>

              {/* Lista de vehículos */}
              <div className="flex-1 overflow-y-auto overscroll-contain">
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
                ) : (
                  visitantes.map(v => (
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
                      {/* Encabezado tipo hero: fondo oscuro con resplandores de acento */}
                      <div className="relative overflow-hidden bg-gray-900 p-5 lg:p-6">
                        <div className="pointer-events-none absolute -right-10 -top-16 w-56 h-56 rounded-full bg-emerald-500/20 blur-3xl" />
                        <div className="pointer-events-none absolute -left-16 -bottom-24 w-56 h-56 rounded-full bg-blue-500/10 blur-3xl" />

                        <div className="relative flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-3">
                              <span className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-white/10 border border-white/10 text-[10px] font-bold text-white/70 uppercase tracking-wider">
                                <VehiculoIcon tipo={seleccionado.tipo_vehiculo} size="xs" mono className="!text-white/70" />
                                {seleccionado.placa?.toUpperCase() === 'ELECTRICA' ? 'Eléctrica' : seleccionado.tipo_vehiculo}
                              </span>
                              <span className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/20 text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                Activo
                              </span>
                            </div>
                            <h2 className="text-3xl lg:text-[2.25rem] font-bold text-white tracking-[0.06em] leading-none font-mono">
                              {seleccionado.placa?.toUpperCase() || '—'}
                            </h2>
                          </div>
                          <div className="text-right shrink-0 pt-1">
                            <p className="text-[10px] text-white/40 uppercase tracking-wider mb-1">Recibo</p>
                            <p className="text-xl font-mono font-bold text-white">#{seleccionado.numero_recibo}</p>
                          </div>
                        </div>
                      </div>

                      {/* Borde perforado estilo boleto */}
                      <div className="relative mx-5 lg:mx-6 border-t border-dashed border-gray-200">
                        <div className="absolute -left-[34px] -top-[9px] w-4 h-4 rounded-full bg-[#f0f2f5] border border-gray-100" />
                        <div className="absolute -right-[34px] -top-[9px] w-4 h-4 rounded-full bg-[#f0f2f5] border border-gray-100" />
                      </div>

                      {/* Cuadrícula de datos: visita, vigilante, entrada, tiempo */}
                      <div className="p-5 lg:p-6 grid grid-cols-2 gap-3">
                        {seleccionado.visita_a && (
                          <div className="rounded-2xl bg-gray-50 p-3.5">
                            <div className="flex items-center gap-1.5 mb-1.5 text-gray-400">
                              <User size={12} />
                              <p className="text-[10px] font-bold uppercase tracking-wider">Visita a</p>
                            </div>
                            <p className="text-sm font-bold text-gray-800 truncate">{seleccionado.visita_a}</p>
                          </div>
                        )}

                        {(seleccionado.vigilante_entrada_id || seleccionado.vigilante_nombre) && (
                          <div className="rounded-2xl bg-gray-50 p-3.5">
                            <div className="flex items-center gap-1.5 mb-1.5 text-gray-400">
                              <ShieldCheck size={12} />
                              <p className="text-[10px] font-bold uppercase tracking-wider">Vigilante</p>
                            </div>
                            <p className="text-sm font-bold text-gray-800 truncate">
                              {vigilantes.find(v => v.id === seleccionado.vigilante_entrada_id)?.nombre || '—'}
                            </p>
                          </div>
                        )}

                        <div className="rounded-2xl bg-gray-50 p-3.5">
                          <div className="flex items-center gap-1.5 mb-1.5 text-gray-400">
                            <Clock size={12} />
                            <p className="text-[10px] font-bold uppercase tracking-wider">Entrada</p>
                          </div>
                          <p className="text-sm font-bold text-gray-800">{formatHora(seleccionado.fecha_entrada)}</p>
                          <p className="text-xs text-gray-400 mt-0.5">{formatFecha(seleccionado.fecha_entrada)}</p>
                        </div>

                        <div className="rounded-2xl bg-gray-50 p-3.5">
                          <div className="flex items-center gap-1.5 mb-1.5 text-gray-400">
                            <Timer size={12} />
                            <p className="text-[10px] font-bold uppercase tracking-wider">Tiempo</p>
                          </div>
                          <p className="text-sm font-bold text-gray-800">
                            {duracionTexto(calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo).mins)}
                          </p>
                          <p className="text-xs text-gray-400 mt-0.5">desde entrada</p>
                        </div>
                      </div>

                      {/* A cobrar ahora — destacado en color de acento, no en caja oscura */}
                      <div className="mx-5 lg:mx-6 mb-5 lg:mb-6 rounded-2xl bg-emerald-50/60 border border-emerald-100 px-4 py-4 flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-emerald-500 flex items-center justify-center shrink-0">
                          <DollarSign size={20} className="text-white" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold text-emerald-600/70 uppercase tracking-wider mb-0.5">A cobrar ahora</p>
                          <p className="text-3xl font-bold text-emerald-600 tracking-tight leading-none">
                            {formatPesos(calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo).total)}
                          </p>
                          {calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo).total === 0 && (
                            <p className="text-xs text-emerald-600/60 mt-1">Las primeras 2 horas son gratuitas</p>
                          )}
                        </div>
                      </div>

                      {/* Acciones admin */}
                      {esAdmin && (
                        <div className="flex items-center gap-2 px-5 lg:px-6 py-3 border-t border-gray-100">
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

                      {/* Botón salida — integrado dentro de la misma tarjeta */}
                      <div className="px-5 lg:px-6 pb-5 lg:pb-6 pt-1">
                        <button
                          onClick={() => setModalSalida(true)}
                          className="w-full flex items-center justify-center gap-2.5 py-3.5 rounded-2xl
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