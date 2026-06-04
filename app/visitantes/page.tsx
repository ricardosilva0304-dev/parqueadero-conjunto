'use client'

import { useState, useEffect, useRef } from 'react'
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
import {
  Car, Printer, LogOut, ChevronLeft, CheckCircle2, AlertCircle,
  X, Pencil, Trash2, Bike, AlertTriangle, Save
} from 'lucide-react'

function formatHora(iso: string) {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
}
function formatFecha(iso: string) {
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })
}
function formatPesos(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

const inputCls = `w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors placeholder:text-gray-300`
const selectCls = `w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors`
const labelCls = "block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5"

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

  const handleConfirm = async () => {
    if (!opcion) return
    if (opcion === 'pendiente' && !motivo.trim()) return
    setLoading(true)
    await onConfirm(opcion, vigilanteId || undefined, motivo.trim() || undefined)
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100">
          <div>
            <h2 className="font-semibold text-gray-900 text-base">Registrar salida</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Placa <span className="font-bold text-gray-700">{placa}</span>
              {total > 0 && <> · <span className="font-bold text-gray-700">{formatPesos(total)}</span></>}
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 transition-colors"><X size={18} /></button>
        </div>
        <div className="px-5 py-5 space-y-3">
          <div>
            <label className={labelCls}>Vigilante que registra salida</label>
            <select value={vigilanteId} onChange={e => setVigilanteId(e.target.value)} className={selectCls}>
              <option value="">Sin asignar</option>
              {vigilantes.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
          </div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest pt-1">¿Cómo quedó el pago?</p>
          {(['pagado', 'pendiente'] as const).map(op => (
            <button key={op} onClick={() => setOpcion(op)}
              className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left
                ${opcion === op
                  ? op === 'pagado' ? 'border-emerald-400 bg-emerald-50' : 'border-amber-400 bg-amber-50'
                  : 'border-gray-100 bg-white hover:border-gray-200'}`}>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0
                ${opcion === op ? op === 'pagado' ? 'bg-emerald-100' : 'bg-amber-100' : 'bg-gray-100'}`}>
                {op === 'pagado'
                  ? <CheckCircle2 size={20} className={opcion === op ? 'text-emerald-600' : 'text-gray-400'} />
                  : <AlertCircle size={20} className={opcion === op ? 'text-amber-600' : 'text-gray-400'} />}
              </div>
              <div>
                <p className={`font-semibold text-sm ${opcion === op ? op === 'pagado' ? 'text-emerald-800' : 'text-amber-800' : 'text-gray-800'}`}>
                  {op === 'pagado' ? 'Pagó de inmediato' : 'Quedó pendiente'}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {op === 'pagado' ? 'El visitante canceló el valor al salir' : 'El pago se realizará después'}
                </p>
              </div>
              {opcion === op && <div className={`ml-auto w-4 h-4 rounded-full shrink-0 ${op === 'pagado' ? 'bg-emerald-500' : 'bg-amber-500'}`} />}
            </button>
          ))}
          {opcion === 'pendiente' && (
            <div>
              <label className={labelCls}>Motivo <span className="text-red-400">*</span></label>
              <textarea value={motivo} onChange={e => setMotivo(e.target.value)}
                placeholder="Ej: Residente avaló la deuda, se cobra el viernes..." rows={3} autoFocus
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-amber-400 bg-white text-gray-900 placeholder:text-gray-300 resize-none transition-colors" />
              {!motivo.trim() && <p className="text-xs text-amber-600 mt-1">Escribe el motivo para continuar</p>}
            </div>
          )}
          <button onClick={handleConfirm} disabled={!opcion || loading || (opcion === 'pendiente' && !motivo.trim())}
            className="w-full py-3.5 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed mt-1 bg-gray-900 text-white hover:bg-gray-800">
            {loading ? 'Procesando...' : 'Confirmar salida'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Modal editar ──────────────────────────────────────────────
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
            <h2 className="font-semibold text-gray-900 text-base flex items-center gap-2">
              <Pencil size={15} className="text-gray-400" /> Editar registro
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">Solo la administradora puede hacer cambios</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 transition-colors"><X size={18} /></button>
        </div>
        <div className="px-5 py-5 space-y-4">
          <div>
            <label className={labelCls}>Placa</label>
            <input value={placa} onChange={e => setPlaca(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
              placeholder="ABC-123" maxLength={8}
              className={`${inputCls} uppercase font-bold tracking-wider text-base`} />
          </div>
          <div>
            <label className={labelCls}>Tipo de vehículo</label>
            <div className="grid grid-cols-2 gap-2">
              {(['carro', 'moto'] as const).map(tipo => (
                <button key={tipo} type="button" onClick={() => setTipoVehiculo(tipo)}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-semibold text-sm transition-all capitalize
                    ${tipoVehiculo === tipo ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300'}`}>
                  {tipo === 'carro' ? <Car size={16} /> : <Bike size={16} />} {tipo}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelCls}>Visita a (apartamento)</label>
            <input value={visitaA} onChange={e => setVisitaA(e.target.value)}
              placeholder="T7 Apto 302 - José..." className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Celular <span className="text-gray-300 font-normal normal-case">(opc.)</span></label>
            <input value={celular} onChange={e => setCelular(e.target.value)}
              placeholder="300 000 0000" type="tel" className={inputCls} />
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
              placeholder="Ej: Error del sistema, registro duplicado corregido..."
              rows={2}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-gray-400 bg-white text-gray-900 placeholder:text-gray-300 resize-none transition-colors" />
          </div>
          {error && (
            <div className="flex items-center gap-2 px-3 py-2.5 bg-red-50 border border-red-100 rounded-xl">
              <AlertTriangle size={13} className="text-red-400 shrink-0" />
              <p className="text-xs text-red-600">{error}</p>
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} disabled={loading}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50">
              Cancelar
            </button>
            <button onClick={handleGuardar} disabled={loading}
              className="flex-1 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
              {loading
                ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Guardando...</>
                : <><Save size={14} /> Guardar cambios</>}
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
            <p className="font-semibold text-red-800 text-sm">Eliminar registro</p>
            <p className="text-xs text-red-500 mt-0.5">Esta acción no se puede deshacer</p>
          </div>
          <button onClick={onClose} className="ml-auto p-1.5 text-red-300 hover:text-red-600"><X size={16} /></button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <div className="bg-gray-50 rounded-xl p-4 space-y-2">
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Recibo</span>
              <span className="font-mono font-bold text-gray-800 text-sm">#{registro.numero_recibo}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Placa</span>
              <span className="font-black text-gray-900 tracking-wider">{registro.placa?.toUpperCase() || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Entrada</span>
              <span className="text-xs text-gray-600">{formatFecha(registro.fecha_entrada)} {formatHora(registro.fecha_entrada)}</span>
            </div>
            {registro.visita_a && (
              <div className="flex justify-between gap-3">
                <span className="text-xs text-gray-400 shrink-0">Visita a</span>
                <span className="text-xs text-gray-600 text-right truncate">{registro.visita_a}</span>
              </div>
            )}
          </div>
          <div className="flex items-start gap-2 px-1">
            <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
            <p className="text-xs text-gray-500">
              El registro quedará en el <span className="font-semibold text-gray-700">historial de auditoría</span> con tu nombre, fecha y hora.
            </p>
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} disabled={cargando}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50">
              Cancelar
            </button>
            <button onClick={onConfirmar} disabled={cargando}
              className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
              {cargando
                ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Eliminando...</>
                : <><Trash2 size={14} /> Sí, eliminar</>}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Panel post-salida: recibo listo para imprimir ─────────────
// Se muestra DESPUÉS de confirmar la salida, con todos los datos
// ya guardados (fecha_salida real, vigilantes, total, estado_pago).
function PanelReciboListo({
  registro,
  total,
  vigilanteEntrada,
  vigilanteSalida,
  config,
  onFallback,
  onCerrar,
}: {
  registro: any
  total: number
  vigilanteEntrada?: string
  vigilanteSalida?: string
  config: any
  onFallback: () => void
  onCerrar: () => void
}) {
  return (
    <div className="p-3 sm:p-5 lg:p-8 max-w-xl mx-auto w-full space-y-3 sm:space-y-4 fade-in">
      {/* Header con check verde */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-4 sm:p-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
            <CheckCircle2 size={24} className="text-emerald-600" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-gray-900 text-base">Salida registrada</p>
            <p className="text-xs text-gray-400 mt-0.5">
              <span className="font-bold text-gray-700">{registro.placa?.toUpperCase()}</span>
              {' · '}Recibo <span className="font-mono font-bold text-gray-700">#{registro.numero_recibo}</span>
            </p>
          </div>
        </div>

        {/* Resumen en dos columnas */}
        <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-gray-400 mb-0.5">Entrada</p>
            <p className="text-sm font-semibold text-gray-900">
              {formatFecha(registro.fecha_entrada)} {formatHora(registro.fecha_entrada)}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-400 mb-0.5">Salida</p>
            <p className="text-sm font-semibold text-gray-900">
              {formatFecha(registro.fecha_salida)} {formatHora(registro.fecha_salida)}
            </p>
          </div>
          {vigilanteEntrada && (
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Vig. entrada</p>
              <p className="text-sm font-semibold text-gray-900 truncate">{vigilanteEntrada}</p>
            </div>
          )}
          {vigilanteSalida && (
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Vig. salida</p>
              <p className="text-sm font-semibold text-gray-900 truncate">{vigilanteSalida}</p>
            </div>
          )}
        </div>
      </div>

      {/* Total */}
      <div className={`rounded-xl sm:rounded-2xl p-4 sm:p-6 text-white ${registro.estado_pago === 'pendiente' ? 'bg-amber-600' : 'bg-gray-900'}`}>
        <div className="flex justify-between items-center gap-4">
          <div>
            <p className="text-xs text-white/60 uppercase tracking-widest mb-1">Total cobrado</p>
            <p className="text-3xl sm:text-4xl font-black">{formatPesos(total)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-white/60 uppercase tracking-widest mb-1">Estado</p>
            <p className="text-sm font-bold capitalize">{registro.estado_pago || 'pagado'}</p>
          </div>
        </div>
        {registro.estado_pago === 'pendiente' && registro.motivo_pendiente && (
          <p className="text-xs text-white/70 mt-2 border-t border-white/20 pt-2">{registro.motivo_pendiente}</p>
        )}
        {total === 0 && (
          <p className="text-xs text-white/60 mt-2">Sin cobro — menos de 2 horas</p>
        )}
      </div>

      {/* Botón imprimir — SIEMPRE visible después de la salida */}
      <ThermalPrintButton
        datos={{
          placa: registro.placa || '',
          tipo_vehiculo: registro.tipo_vehiculo || '',
          visita_a: registro.visita_a,
          fecha_entrada: registro.fecha_entrada,
          fecha_salida: registro.fecha_salida,   // ← fecha real de salida
          numero_recibo: registro.numero_recibo,
          total,
          estado_pago: registro.estado_pago,
          motivo_pendiente: registro.motivo_pendiente,
          vigilanteEntrada,
          vigilanteSalida,
          // Info del conjunto desde config
          nombre_condominio: config?.nombre_condominio,
          nombre_linea2: config?.nombre_linea2,
          nit: config?.nit,
          direccion: config?.direccion,
          email_contacto: config?.email_contacto,
        }}
        onFallback={onFallback}
      />

      <button
        onClick={onCerrar}
        className="w-full py-3 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
      >
        Cerrar
      </button>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════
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

  // Estado del panel post-salida
  const [registroFinalizado, setRegistroFinalizado] = useState<any>(null)
  const [totalFinalizado, setTotalFinalizado] = useState(0)
  const [vigEntradaNombre, setVigEntradaNombre] = useState<string | undefined>()
  const [vigSalidaNombre, setVigSalidaNombre] = useState<string | undefined>()

  const componentRef = useRef<HTMLDivElement>(null)
  const supabaseRef = useRef(createClient())
  const supabase = supabaseRef.current

  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 30000)
    return () => clearInterval(t)
  }, [])

  // Init: sesión + config + vigilantes + rol — solo una vez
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

  // Fetch de visitantes activos + realtime — usa un nombre de canal único por montaje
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, fetchV)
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

      // finalizarSalida devuelve el registro ya actualizado con fecha_salida real
      const registroActualizado = await finalizarSalida(
        seleccionado.id, total, estadoPago, motivoPendiente, vigilanteId
      )

      // Resolver nombres de vigilantes
      const nombreEntrada = seleccionado.vigilante_entrada_id
        ? vigilantes.find(v => v.id === seleccionado.vigilante_entrada_id)?.nombre
        : undefined
      const nombreSalida = vigilanteId
        ? vigilantes.find(v => v.id === vigilanteId)?.nombre
        : undefined

      // Guardar todo en estado para el panel post-salida
      setRegistroFinalizado(registroActualizado)
      setTotalFinalizado(total)
      setVigEntradaNombre(nombreEntrada)
      setVigSalidaNombre(nombreSalida)

      // Quitar de la lista activa y cerrar modal
      setVisitantes(prev => prev.filter(v => v.id !== seleccionado.id))
      setSeleccionado(null)
      setModalSalida(false)

      // Mostrar panel de recibo (en móvil ir a detalle)
      setVistaMovil('detalle')
    } catch (e: any) {
      setErrorAccion(e?.message || 'Error al procesar la salida. Intenta de nuevo.')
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

  const cerrarPanelRecibo = () => {
    setRegistroFinalizado(null)
    setVistaMovil('lista')
  }

  const seleccionar = (v: any) => {
    setRegistroFinalizado(null)  // limpiar panel post-salida si había uno abierto
    setSeleccionado(v)
    setVistaMovil('detalle')
    setErrorAccion('')
  }
  const volver = () => {
    setSeleccionado(null)
    setRegistroFinalizado(null)
    setVistaMovil('lista')
  }

  // El panel derecho muestra: post-salida > detalle activo > vacío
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

      <div className="min-h-dvh bg-[#f5f5f5]">
        <Sidebar />
        <div className="flex flex-col min-h-dvh lg:ml-60">
          <TopBar titulo="Visitantes" />

          <div className="flex h-[calc(100dvh-56px)] lg:h-dvh overflow-hidden">

            {/* ── LISTA ── */}
            <div className={`w-full lg:w-80 xl:w-96 shrink-0 border-r border-gray-100 flex flex-col bg-white
              ${(vistaMovil === 'detalle') ? 'hidden lg:flex' : 'flex'}`}>
              <div className="flex items-center justify-between px-4 py-3 sm:py-4 border-b border-gray-100 shrink-0">
                <div>
                  <h1 className="font-semibold text-gray-900 text-sm sm:text-base">Vehículos adentro</h1>
                  <p className="text-xs text-gray-400 mt-0.5">{visitantes.length} activo{visitantes.length !== 1 ? 's' : ''}</p>
                </div>
                <RegistroVisitanteModal onSuccess={() => setRefreshKey(k => k + 1)} />
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain">
                {visitantes.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-40 text-gray-300 px-4">
                    <Car size={32} strokeWidth={1} className="mb-2" />
                    <p className="text-sm text-center">Sin vehículos en este momento</p>
                  </div>
                ) : (
                  visitantes.map((v) => {
                    const { total } = calcularCobro(v.fecha_entrada, v.tipo_vehiculo)
                    const activo = seleccionado?.id === v.id
                    return (
                      <button key={v.id} onClick={() => seleccionar(v)}
                        className={`w-full text-left px-4 py-3 border-b border-gray-50 transition-colors border-l-2 active:bg-gray-50
                          ${activo ? 'bg-gray-50 border-l-gray-900' : 'border-l-transparent hover:bg-gray-50/60'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-gray-900 text-base tracking-wider">{v.placa?.toUpperCase() || '—'}</span>
                          <span className="text-xs font-mono text-gray-400 shrink-0">#{v.numero_recibo}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-xs text-gray-400 capitalize">{v.tipo_vehiculo}</span>
                          <span className="text-xs text-gray-300">·</span>
                          <span className="text-xs text-gray-400">{formatHora(v.fecha_entrada)}</span>
                          {total > 0 && <>
                            <span className="text-xs text-gray-300">·</span>
                            <span className="text-xs font-semibold text-emerald-600">{formatPesos(total)}</span>
                          </>}
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            {/* ── PANEL DERECHO ── */}
            <div className={`flex-1 min-w-0 overflow-y-auto overscroll-contain bg-[#f5f5f5]
              ${vistaMovil === 'lista' && !mostrarPanelRecibo && !mostrarDetalle ? 'hidden lg:flex lg:flex-col' : 'flex flex-col'}`}>

              {/* POST-SALIDA: panel de recibo listo */}
              {mostrarPanelRecibo && (
                <>
                  <div className="flex items-center gap-2 px-4 pt-4 lg:hidden">
                    <button onClick={volver} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors">
                      <ChevronLeft size={16} /> Volver
                    </button>
                  </div>
                  <PanelReciboListo
                    registro={registroFinalizado}
                    total={totalFinalizado}
                    vigilanteEntrada={vigEntradaNombre}
                    vigilanteSalida={vigSalidaNombre}
                    config={config}
                    onFallback={() => handlePrint()}
                    onCerrar={cerrarPanelRecibo}
                  />
                  {/* Recibo oculto para window.print fallback */}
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

              {/* DETALLE DE VEHÍCULO ACTIVO */}
              {mostrarDetalle && (
                <div className="p-3 sm:p-5 lg:p-8 max-w-xl mx-auto w-full space-y-3 sm:space-y-4 fade-in" key={seleccionado.id}>
                  <button onClick={volver} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors lg:hidden mb-1">
                    <ChevronLeft size={16} /> Volver
                  </button>

                  {/* Card principal */}
                  <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-4 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1">Placa</p>
                        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-gray-900 tracking-wider truncate">
                          {seleccionado.placa?.toUpperCase() || '—'}
                        </h2>
                        <p className="text-xs sm:text-sm text-gray-400 mt-1.5 capitalize">{seleccionado.tipo_vehiculo}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs text-gray-400 uppercase tracking-widest mb-1">Recibo</p>
                        <p className="text-xl sm:text-2xl font-mono font-black text-gray-900">#{seleccionado.numero_recibo}</p>
                      </div>
                    </div>

                    {esAdmin && (
                      <div className="flex gap-2 mt-4 pt-4 border-t border-gray-100">
                        <button onClick={() => { setErrorAccion(''); setModalEditar(true) }}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                          <Pencil size={13} /> Editar
                        </button>
                        <button onClick={() => { setErrorAccion(''); setModalEliminar(true) }}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-100 text-xs font-medium text-red-500 hover:bg-red-50 transition-colors">
                          <Trash2 size={13} /> Eliminar
                        </button>
                        <span className="ml-auto text-[10px] text-gray-300 self-center">Solo admin</span>
                      </div>
                    )}
                  </div>

                  {errorAccion && (
                    <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-100 rounded-xl">
                      <AlertTriangle size={13} className="text-red-400 shrink-0" />
                      <p className="text-xs text-red-600">{errorAccion}</p>
                      <button onClick={() => setErrorAccion('')} className="ml-auto text-red-300 hover:text-red-500"><X size={13} /></button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 sm:gap-3">
                    <InfoCard label="Visita a" value={seleccionado.visita_a || '—'} />
                    <InfoCard label="Entrada" value={`${formatFecha(seleccionado.fecha_entrada)} ${formatHora(seleccionado.fecha_entrada)}`} />
                  </div>

                  {/* Cobro en tiempo real */}
                  <div className="bg-gray-900 rounded-xl sm:rounded-2xl p-4 sm:p-6 text-white">
                    <div className="flex justify-between items-center gap-4">
                      <div>
                        <p className="text-xs text-gray-400 uppercase tracking-widest mb-1">Tiempo</p>
                        <p className="text-xl sm:text-2xl font-bold">
                          {(() => {
                            const { mins } = calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo)
                            if (mins < 60) return `${mins}m`
                            return `${Math.floor(mins / 60)}h ${mins % 60}m`
                          })()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-gray-400 uppercase tracking-widest mb-1">Total</p>
                        <p className="text-2xl sm:text-3xl lg:text-4xl font-black">
                          {formatPesos(calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo).total)}
                        </p>
                      </div>
                    </div>
                    {calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo).total === 0 && (
                      <p className="text-xs text-gray-500 mt-2">Las primeras 2 horas son gratuitas</p>
                    )}
                  </div>

                  <div className="pb-4">
                    <button
                      onClick={() => setModalSalida(true)}
                      className="w-full flex items-center justify-center gap-2 py-3.5 sm:py-4 rounded-xl bg-gray-900 text-white font-semibold text-sm sm:text-base hover:bg-gray-800 active:scale-[0.98] transition-all"
                    >
                      <LogOut size={17} /> Registrar salida
                    </button>
                  </div>
                </div>
              )}

              {/* VACÍO */}
              {!mostrarPanelRecibo && !mostrarDetalle && (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-300 p-8">
                  <Car size={48} strokeWidth={1} className="mb-3" />
                  <p className="text-sm text-gray-400 text-center">Selecciona un vehículo de la lista</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modales */}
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

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-gray-400 mb-1">{label}</p>
      <p className="font-semibold text-gray-900 text-sm leading-snug truncate">{value}</p>
    </div>
  )
}