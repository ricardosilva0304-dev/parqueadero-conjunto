'use client'

import { useState, useEffect, useRef } from 'react'
import { TopBar } from '@/components/top-bar'
import { useReactToPrint } from 'react-to-print'
import { createClient } from '@/lib/supabase/client'
import { finalizarSalida, getVigilantes } from './actions'
import { Sidebar } from '@/components/sidebar'
import { ReciboPrint } from '@/components/recibo-print'
import RegistroVisitanteModal from '@/components/registro-visitante-modal'
import { Car, Printer, LogOut, ChevronLeft, CheckCircle2, AlertCircle, X } from 'lucide-react'

function formatHora(iso: string) {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
}
function formatFecha(iso: string) {
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })
}
function formatPesos(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

const selectClass = `w-full px-3 py-3 text-sm rounded-lg border border-gray-200
  focus:outline-none focus:border-gray-400 bg-white text-gray-900 transition-colors`

// ── Modal de salida ──────────────────────────────────────────
function ModalSalida({
  placa, total, vigilantes, onConfirm, onClose
}: {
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
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-5 space-y-3">
          {/* Vigilante de salida */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
              Vigilante que registra salida
            </label>
            <select value={vigilanteId} onChange={e => setVigilanteId(e.target.value)} className={selectClass}>
              <option value="">Sin asignar</option>
              {vigilantes.map(v => (
                <option key={v.id} value={v.id}>{v.nombre}</option>
              ))}
            </select>
          </div>

          <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest pt-1">¿Cómo quedó el pago?</p>

          <button onClick={() => setOpcion('pagado')}
            className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left
              ${opcion === 'pagado' ? 'border-emerald-400 bg-emerald-50' : 'border-gray-100 bg-white hover:border-gray-200'}`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0
              ${opcion === 'pagado' ? 'bg-emerald-100' : 'bg-gray-100'}`}>
              <CheckCircle2 size={20} className={opcion === 'pagado' ? 'text-emerald-600' : 'text-gray-400'} />
            </div>
            <div>
              <p className={`font-semibold text-sm ${opcion === 'pagado' ? 'text-emerald-800' : 'text-gray-800'}`}>Pagó de inmediato</p>
              <p className="text-xs text-gray-400 mt-0.5">El visitante canceló el valor al salir</p>
            </div>
            {opcion === 'pagado' && <div className="ml-auto w-4 h-4 rounded-full bg-emerald-500 shrink-0" />}
          </button>

          <button onClick={() => setOpcion('pendiente')}
            className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left
              ${opcion === 'pendiente' ? 'border-amber-400 bg-amber-50' : 'border-gray-100 bg-white hover:border-gray-200'}`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0
              ${opcion === 'pendiente' ? 'bg-amber-100' : 'bg-gray-100'}`}>
              <AlertCircle size={20} className={opcion === 'pendiente' ? 'text-amber-600' : 'text-gray-400'} />
            </div>
            <div>
              <p className={`font-semibold text-sm ${opcion === 'pendiente' ? 'text-amber-800' : 'text-gray-800'}`}>Quedó pendiente</p>
              <p className="text-xs text-gray-400 mt-0.5">El pago se realizará después</p>
            </div>
            {opcion === 'pendiente' && <div className="ml-auto w-4 h-4 rounded-full bg-amber-500 shrink-0" />}
          </button>

          {opcion === 'pendiente' && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-200">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                Motivo del pendiente <span className="text-red-400">*</span>
              </label>
              <textarea value={motivo} onChange={e => setMotivo(e.target.value)}
                placeholder="Ej: Residente avaló la deuda, se cobra el viernes..."
                rows={3} autoFocus
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-gray-200
                           focus:outline-none focus:border-amber-400 bg-white text-gray-900
                           placeholder:text-gray-300 resize-none transition-colors" />
              {!motivo.trim() && <p className="text-xs text-amber-600 mt-1">Escribe el motivo para continuar</p>}
            </div>
          )}

          <button onClick={handleConfirm}
            disabled={!opcion || loading || (opcion === 'pendiente' && !motivo.trim())}
            className="w-full py-3.5 rounded-xl text-sm font-semibold transition-all active:scale-[0.98]
                       disabled:opacity-40 disabled:cursor-not-allowed mt-1
                       bg-gray-900 text-white hover:bg-gray-800">
            {loading ? 'Procesando...' : 'Confirmar salida'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════
export default function VisitantesPage() {
  const [visitantes, setVisitantes] = useState<any[]>([])
  const [seleccionado, setSeleccionado] = useState<any>(null)
  const [config, setConfig] = useState<any>(null)
  const [modalSalida, setModalSalida] = useState(false)
  const [vistaMovil, setVistaMovil] = useState<'lista' | 'detalle'>('lista')
  const [vigilantes, setVigilantes] = useState<{ id: string; nombre: string }[]>([])
  const [tick, setTick] = useState(0)
  const [datosImpresion, setDatosImpresion] = useState<{ vigilanteEntrada?: string; vigilanteSalida?: string } | null>(null)
  const [shouldPrint, setShouldPrint] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const componentRef = useRef<HTMLDivElement>(null)
  const supabase = createClient()

  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 30000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return
      const [{ data: cfg }, vigs] = await Promise.all([
        supabase.from('configuracion').select('*').single(),
        getVigilantes()
      ])
      if (cfg) setConfig(cfg)
      setVigilantes(vigs)
    })

    const fetchV = async () => {
      const { data } = await supabase
        .from('registros').select('*')
        .eq('estado_registro', 'activo')
        .order('fecha_entrada', { ascending: false })
      if (data) setVisitantes(data)
    }
    fetchV()

    const ch = supabase.channel('visitantes_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, fetchV)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [refreshKey])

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
    documentTitle: `Recibo_${seleccionado?.placa || ''}`,
  })

  // Dispara la impresión solo después de que el DOM se actualice con los datos correctos
  useEffect(() => {
    if (shouldPrint) {
      handlePrint()
      setShouldPrint(false)
      setSeleccionado(null)
      setVistaMovil('lista')
    }
  }, [shouldPrint])

  const handleConfirmarSalida = async (
    estadoPago: 'pagado' | 'pendiente',
    vigilanteId?: string,
    motivoPendiente?: string
  ) => {
    if (!seleccionado) return
    try {
      const { total } = calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo)
      await finalizarSalida(seleccionado.id, total, estadoPago, motivoPendiente, vigilanteId)

      // Resolver nombres de vigilantes desde el array ya cargado
      const nombreEntrada = seleccionado.vigilante_entrada_id
        ? vigilantes.find(v => v.id === seleccionado.vigilante_entrada_id)?.nombre ?? null
        : null
      const nombreSalida = vigilanteId
        ? vigilantes.find(v => v.id === vigilanteId)?.nombre ?? null
        : null

      setDatosImpresion({ vigilanteEntrada: nombreEntrada ?? undefined, vigilanteSalida: nombreSalida ?? undefined })
      setModalSalida(false)
      setShouldPrint(true)
    } catch { alert('Error al procesar la salida.') }
  }

  const seleccionar = (v: any) => { setSeleccionado(v); setVistaMovil('detalle') }
  const volver = () => { setSeleccionado(null); setVistaMovil('lista') }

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

      <div className="flex min-h-dvh bg-[#f5f5f5] overflow-x-hidden">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden w-full lg:ml-60 lg:w-[calc(100%-240px)]">
          <TopBar titulo="Visitantes" />

          <div className="flex h-[calc(100dvh-56px)] lg:h-dvh overflow-hidden">

            {/* ── LISTA ── */}
            <div className={`w-full lg:w-80 xl:w-96 shrink-0 border-r border-gray-100 flex flex-col bg-white
              ${vistaMovil === 'detalle' ? 'hidden lg:flex' : 'flex'}`}>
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
                          <span className="font-black text-gray-900 text-base tracking-wider">{v.placa.toUpperCase()}</span>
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

            {/* ── DETALLE ── */}
            <div className={`flex-1 min-w-0 overflow-y-auto overscroll-contain bg-[#f5f5f5]
              ${vistaMovil === 'lista' && !seleccionado ? 'hidden lg:flex lg:flex-col' : 'flex flex-col'}`}>
              {seleccionado ? (
                <div className="p-3 sm:p-5 lg:p-8 max-w-xl mx-auto w-full space-y-3 sm:space-y-4 fade-in" key={seleccionado.id}>
                  <button onClick={volver} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors lg:hidden mb-1">
                    <ChevronLeft size={16} /> Volver
                  </button>

                  <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-4 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1">Placa</p>
                        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-gray-900 tracking-wider truncate">
                          {seleccionado.placa.toUpperCase()}
                        </h2>
                        <p className="text-xs sm:text-sm text-gray-400 mt-1.5 capitalize">{seleccionado.tipo_vehiculo}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs text-gray-400 uppercase tracking-widest mb-1">Recibo</p>
                        <p className="text-xl sm:text-2xl font-mono font-black text-gray-900">#{seleccionado.numero_recibo}</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:gap-3">
                    <InfoCard label="Visita a" value={seleccionado.visita_a || '—'} />
                    <InfoCard label="Entrada" value={`${formatFecha(seleccionado.fecha_entrada)} ${formatHora(seleccionado.fecha_entrada)}`} />
                  </div>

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

                  <div className="flex gap-2 sm:gap-3 pb-4">
                    <button onClick={() => setModalSalida(true)}
                      className="flex-1 flex items-center justify-center gap-2 py-3.5 sm:py-4 rounded-xl
                                 bg-gray-900 text-white font-semibold text-sm sm:text-base
                                 hover:bg-gray-800 active:scale-[0.98] transition-all">
                      <LogOut size={17} />
                      Registrar salida
                    </button>
                    <button onClick={() => handlePrint()}
                      className="px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl border border-gray-200 bg-white
                                 text-gray-600 hover:bg-gray-50 active:scale-[0.98] transition-all shrink-0">
                      <Printer size={17} />
                    </button>
                  </div>

                  <div className="hidden">
                    <div ref={componentRef}>
                      <ReciboPrint
                        data={seleccionado}
                        total={calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo).total}
                        vigilanteEntrada={datosImpresion?.vigilanteEntrada}
                        vigilanteSalida={datosImpresion?.vigilanteSalida}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-300 p-8">
                  <Car size={48} strokeWidth={1} className="mb-3" />
                  <p className="text-sm text-gray-400 text-center">Selecciona un vehículo de la lista</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {modalSalida && seleccionado && (
        <ModalSalida
          placa={seleccionado.placa.toUpperCase()}
          total={calcularCobro(seleccionado.fecha_entrada, seleccionado.tipo_vehiculo).total}
          vigilantes={vigilantes}
          onConfirm={handleConfirmarSalida}
          onClose={() => setModalSalida(false)}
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